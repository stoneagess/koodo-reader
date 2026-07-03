# Koodo Reader 软件效率优化设计文档

## 1. Design Goals

本设计文档根据 `optimization-requirements.md` 给出保守、分阶段、可验证的优化方案。设计原则如下：

- 优先解决用户可感知最强的问题：重复打开、长时间无响应、视图切换卡顿、搜索卡顿。
- 优先采用小范围改动和批量化改造，避免一次性重写核心阅读器。
- 保持现有数据语义、同步语义和平台兼容性。
- 对高风险优化提供分阶段落地、灰度开关或回退路径。

## 2. Current Hotspots

### 2.1 打开图书

- 前端书籍组件点击后直接调用打开逻辑，没有按 book key 互斥。
- Electron 主进程 `open-book` 每次创建新 reader window，没有复用同一本书窗口。
- Electron 渲染进程存在同步读完整本书的路径，大文件会阻塞 UI。

### 2.2 阅读器渲染

- 页面 rendered 后执行位置保存、替换规则加载、DOM 遍历、笔记高亮查询、事件绑定等多项工作。
- 替换规则和高亮数据没有稳定的按书/章节缓存。
- resize 会触发 reader reload，可能导致重渲染成本较高。

### 2.3 搜索

- 全书搜索等待一次性返回全部结果。
- 替换规则导致额外串行搜索。
- 搜索结果一次性排序和渲染，结果多时阻塞侧栏。

### 2.4 书库与笔记列表

- 书库首屏和加载更多阶段逐条读取完整书籍记录。
- 每个书籍组件独立读取封面、检测封面存在、检测离线状态。
- 笔记/高亮卡片和阅读侧栏存在逐条 `getRecord` 的 N+1 查询。
- 视图模式切换会造成组件批量重新挂载。

### 2.5 启动、导入、同步、备份

- 启动时直接生成快照。
- 导入文件存在重复读取，文件夹导入递归扫描为同步 IO。
- 同步任务并发较高，可能触发云端限流。
- 备份/恢复会全量读写和压缩大量文件。

## 3. Proposed Architecture

### 3.1 打开图书幂等层

新增两层保护：

1. Renderer 层打开互斥
   - 维护 `openingBookKeys`。
   - 同一本书正在打开时，后续点击直接忽略或聚焦已有打开流程。
   - 打开失败、取消、窗口确认创建后清理状态。

2. Main 层窗口复用
   - 维护 `readerWindowsByBookKey: Map<string, BrowserWindow>`。
   - `open-book` IPC payload 增加 `bookKey`。
   - 如果 map 中存在未销毁窗口，则 restore/focus，不再新建。
   - 窗口 close 时删除对应 key。

回退方案：保留原 `readerWindow` 逻辑作为兜底；如果 payload 缺少 `bookKey`，走旧逻辑。

### 3.2 文件读取和大书打开

短期方案：

- Electron 中将同步读文件路径迁移到异步读取，避免阻塞 renderer。
- 打开大文件时先展示 loading 状态。
- 同一本书的下载、离线检查、打开准备共用同一个 Promise。

中期方案：

- 将大文件解析、MD5、导入元数据生成放到 Worker 或主进程。
- 如果 Kookit rendition 支持按章节/页读取，则逐步接入懒加载接口。

回退方案：异步读取失败时保留现有读取逻辑，并记录错误。

### 3.3 阅读器 rendered 后任务拆分

将 rendered 回调中的工作分成即时任务和延迟任务：

- 即时任务：更新当前章节、当前页、必要的阅读位置。
- 延迟任务：替换规则应用、高亮渲染、辅助 UI 刷新。
- 批处理任务：位置保存、阅读时间、书签状态检查。

设计细节：

- 替换规则按 `bookKey + rulesVersion` 缓存解析结果。
- 高亮数据按 `bookKey + chapterIndex` 查询和缓存。
- `ConfigService.setObjectConfig(recordLocation)` 使用 debounce，退出阅读或窗口关闭时 flush。
- 事件绑定前记录绑定状态，避免同一 iframe/doc 重复绑定。

风险控制：

- 不改变阅读位置结构。
- 如果延迟任务失败，不阻断翻页。

### 3.4 增量搜索

新增搜索任务控制器：

- 每次搜索生成 `searchToken`。
- 用户改关键词或关闭面板时取消旧 token。
- 结果按章节或页分批返回。
- UI 先展示已完成批次，并显示搜索中状态。

搜索结果渲染：

- 搜索结果列表使用虚拟滚动或分页。
- 结果高亮 HTML 生成分批执行。
- 排序优先保持底层章节顺序；如果需要全量排序，只在搜索结束后做轻量修正。

索引策略：

- 第一阶段不持久化索引，只做分批搜索和取消。
- 第二阶段增加内存索引。
- 第三阶段评估磁盘索引，key 使用 `bookKey + md5 + parserOptionsHash + replaceRulesHash`。

风险控制：

- 如果底层 rendition 暂不支持分批搜索，则用 Worker 包装全量搜索，并至少实现取消忽略旧结果和结果列表虚拟化。

### 3.5 书库列表数据层

新增 `BookListDataService` 或扩展 `BookUtil/DatabaseService`，提供批量数据：

- `getBooksByKeys(keys: string[])`
- `getBookSummariesWithSort(sort, order, offset, limit)`
- `getCoverMap(bookKeys: string[])`
- `getOfflineStatusMap(bookKeys: string[])`

列表渲染：

- 使用虚拟列表渲染可见项。
- 视图切换只切换 item renderer，不重新拉完整数据。
- React key 使用 `book.key`，避免 index key 导致错位和无效重建。
- 封面图片懒加载；目录扫描结果按 storageLocation 缓存。

风险控制：

- 先对全部图书页签启用。
- 收藏、书架、搜索结果先复用现有过滤逻辑，只替换渲染和批量取数。

### 3.6 笔记、书签、高亮列表

新增批量查询接口：

- `DatabaseService.getRecordsByKeys(keys, dbName)`
- Electron 使用 `WHERE key IN (...)`。
- Web 模式先 `getAllRecords` 后 Map 过滤，后续再优化本地文件模式。

列表优化：

- `CardList` 使用批量查询加载当前页。
- `NavList` 当前书 notes/highlights 使用按 bookKey 完整查询，避免逐条查。
- 大列表使用虚拟滚动。

风险控制：

- 保持现有排序字段和过滤条件。
- 编辑、删除后只刷新受影响记录或当前页。

### 3.7 数据库索引和分页

Electron SQLite 迁移：

- 启动或打开数据库时执行：
  - `CREATE INDEX IF NOT EXISTS idx_books_md5 ON books(md5)`
  - `CREATE INDEX IF NOT EXISTS idx_notes_bookKey ON notes(bookKey)`
  - `CREATE INDEX IF NOT EXISTS idx_notes_bookKey_key ON notes(bookKey, key)`
  - `CREATE INDEX IF NOT EXISTS idx_bookmarks_bookKey ON bookmarks(bookKey)`

分页查询：

- 为书籍、笔记、书签提供 `LIMIT/OFFSET`。
- Web 模式保持兼容，可先在内存数组上切片。

风险控制：

- 迁移必须幂等。
- 只新增索引，不删除字段或改表结构。

### 3.8 配置缓存

在父组件或数据服务中集中读取：

- `favoriteBooks`
- `deletedBooks`
- `recentBooks`
- `recordLocation`
- `readingTime`
- `shelfList`

传递给子组件：

- 列表 item 通过 props 获取只读状态。
- 写操作仍然调用 `ConfigService`，确保 sync record 生成逻辑不变。

风险控制：

- 配置变更后由父组件刷新缓存。
- 不缓存 token、用户认证、云配置等敏感或强实时数据。

### 3.9 启动快照优化

设计：

- 启动后先渲染主界面。
- 使用 `setTimeout` 或 idle callback 延迟执行快照。
- 增加频率限制，例如每天一次或数据变更后一次。
- 快照失败只记录日志，不弹出阻塞式错误。

风险控制：

- 保留手动备份能力。
- 不删除现有 snapshot 文件格式。

### 3.10 同步优化

设计：

- 保留 `isSyncing` 防重入。
- 将默认并发从 99 调整为按数据源配置：
  - 本地或低风险服务：8
  - 常规云服务：4
  - 已知限流服务：1-2
- 同步成功后根据 compareResult 判断是否需要刷新 books/bookmarks/notes。
- 失败重试继续使用现有指数退避。

风险控制：

- 不改变冲突解决规则。
- 并发配置可集中定义，便于回退。

### 3.11 导入优化

设计：

- 单文件只读取一次 ArrayBuffer。
- MD5、元数据生成和预缓存复用同一 buffer。
- 多文件导入使用并发队列，默认并发 1-2。
- 文件夹扫描改为异步递归，并在扫描和导入阶段都显示进度。
- 支持取消导入队列。

风险控制：

- 大文件导入不并行或限制并行。
- 继续使用 MD5 重复检测。
- 导入失败不影响队列中其它文件。

### 3.12 备份和恢复优化

设计：

- Electron 备份尽量放到主进程执行。
- 使用流式 zip 或分批加入文件，避免一次性读入所有书。
- Web 备份避免 `Promise.all` 全部书籍，改为顺序或小并发加入。
- 恢复时分批写入 book/cover/config，并展示进度。

风险控制：

- 保持现有 zip 目录结构。
- 恢复前保留现有 snapshot 机制。
- 任一阶段失败时给出明确错误，并避免半完成状态被误报成功。

### 3.13 Event Listener Lifecycle

设计：

- 将 listener 回调保存为类字段。
- 在 `componentWillUnmount` 中清理：
  - window resize/focus/mousemove/beforeunload
  - document visibilitychange
  - ipcRenderer reading-finished
  - iframe/doc click/mouseup/contextmenu
  - rendition rendered/page-changed

风险控制：

- 先补齐 Header、ImportLocal、Reader、Viewer。
- 对第三方 rendition 事件，如果没有 off/remove API，则记录绑定状态，避免重复绑定。

## 4. Implementation Phases

### Phase 1: 低风险响应性修复

- 打开图书前端互斥。
- Electron 主进程同书窗口复用。
- Header/ImportLocal/Reader/Viewer listener 清理。
- 启动快照延迟执行。
- 导入单文件避免重复读取。

验证重点：重复点击、启动进入主界面、导入单本、路由切换后无重复事件。

### Phase 2: 列表和数据库批量化

- 新增批量查询 API。
- 书库可见区批量拉完整 book 数据。
- 封面目录扫描缓存。
- 离线状态批量检查。
- CardList/NavList 去除 N+1 查询。
- React key 从 index 改为稳定 key。

验证重点：大书库首屏、滚动、视图切换、笔记列表、删除和编辑后刷新。

### Phase 3: 阅读器翻页减负

- 替换规则缓存。
- 高亮按章节查询和缓存。
- 阅读位置 debounce + flush。
- rendered 后任务拆分。
- 防止 iframe/doc 重复绑定。

验证重点：大 PDF/TXT 翻页、替换规则、笔记高亮、关闭窗口后进度正确。

### Phase 4: 搜索增量化

- 搜索 token 和取消。
- 搜索结果分批展示。
- 搜索结果虚拟列表。
- 评估内存索引或磁盘索引。

验证重点：大书搜索、取消搜索、切换关键词、搜索结果跳转和高亮。

### Phase 5: 重任务后台化

- 同步并发按数据源配置。
- 同步后按变更范围刷新。
- 导入文件夹异步扫描和限流。
- 备份/恢复分批或流式处理。

验证重点：大量文件导入、大书库备份恢复、云同步限流服务、失败恢复。

## 5. Testing Strategy

- 单元测试：
  - 批量查询 API。
  - 配置缓存更新。
  - 打开互斥状态。
  - 搜索取消 token。

- 集成测试：
  - 重复点击同一本书。
  - 切换书库视图。
  - 打开大书并快速翻页。
  - 笔记/高亮列表加载和跳转。

- 手动性能测试：
  - 1000 本书书库。
  - 5000 条笔记/高亮。
  - 500MB PDF 或漫画。
  - 大 TXT 全书搜索。
  - 100 本文件夹导入。
  - 大书库备份恢复。

## 6. Metrics

建议记录以下指标用于前后对比：

- App 首屏可交互时间。
- 图书点击到 reader window 出现时间。
- 大书点击到首屏渲染时间。
- 翻页平均耗时和 95 分位耗时。
- 全书搜索首批结果时间和全部完成时间。
- 书库视图切换耗时。
- 书库首屏数据库请求次数和 IPC 次数。
- 导入单本耗时、批量导入总耗时、峰值内存。
- 同步任务总耗时、失败重试次数。
- 备份和恢复总耗时、峰值内存。

## 7. Rollback Plan

- 打开窗口复用保留缺少 bookKey 时的旧路径。
- 批量查询失败时退回逐条查询。
- 虚拟列表可通过配置回退到当前增量加载。
- 搜索增量化失败时保留旧 `doSearch`，但忽略过期结果。
- 同步并发配置集中管理，可快速恢复旧并发。
- 备份恢复保持旧 zip 结构，避免格式回退问题。

## 8. Risks

- 批量查询和索引迁移如果覆盖不全，可能导致 Web/Electron 行为不一致。
- 搜索增量化受底层 rendition API 能力限制。
- 阅读器 rendered 后任务延迟可能影响高亮出现时机。
- 同步并发降低可能让部分高速网络场景变慢，但会提高稳定性。
- Worker 或主进程迁移需要注意 Electron/Web 双端构建兼容。

## 9. Recommended First Milestone

建议第一个里程碑只包含：

- 同书重复打开幂等。
- 主进程 reader window 按 bookKey 复用。
- Header 和 ImportLocal 事件监听清理。
- 启动快照延迟。
- 导入单文件只读取一次。

这些改动用户收益明显，技术风险低，并且不会触碰核心阅读器渲染和同步冲突逻辑。
