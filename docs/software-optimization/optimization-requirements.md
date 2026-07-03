# Koodo Reader 软件效率优化需求文档

## 1. Context / Objective

Koodo Reader 当前在打开图书、大书阅读、全书搜索、书库视图切换、同步、导入、备份恢复等场景中存在不同程度的响应延迟、重复操作和资源占用问题。本需求文档用于统一记录优化目标、边界、验收标准和风险约束，后续开发应按本文档分阶段落地。

本轮只定义需求，不包含代码实现。

## 2. In Scope

- 图书打开链路的响应速度和重复点击幂等性。
- 阅读器对大文件的打开、翻页、位置保存、替换规则、高亮渲染效率。
- 阅读器全书搜索的响应速度、增量展示、取消和懒加载能力。
- 书库全部图书页签在视图切换、滚动、封面加载、离线状态检测时的效率。
- 笔记、书签、高亮列表的查询和渲染效率。
- 启动、同步、导入、备份、恢复等重任务对 UI 响应性的影响。
- 数据库查询、配置读取、文件系统访问、事件监听清理等基础性能问题。

## 3. Out of Scope

- 不改变图书格式支持范围。
- 不改变同步冲突策略和用户数据语义。
- 不改变现有阅读进度、书签、笔记、高亮、替换规则的数据格式，除非另有兼容迁移方案。
- 不重写阅读器核心渲染引擎。
- 不引入会破坏 Web 端或 Electron 端兼容性的优化。
- 不以牺牲数据完整性换取速度。

## 4. Functional Requirements

### FR-01 图书打开幂等

- The system shall ensure that repeated clicks on the same book while it is opening result in at most one reader instance for that book.
- The system shall focus or restore the existing reader window when the same book is opened again.
- The system shall provide an opening state for a clicked book so the UI can prevent duplicate open requests.
- The system shall keep the ability to open different books independently.

### FR-02 图书打开响应

- The system shall avoid blocking the renderer process with synchronous full-file reads for large books.
- The system shall show user-visible opening or loading state when book preparation takes noticeable time.
- The system shall avoid re-downloading or re-checking the same offline book concurrently.

### FR-03 大书翻页性能

- The system shall limit per-page work to the current page, current chapter, or visible content whenever possible.
- The system shall avoid reloading all notes, highlights, replacement rules, or full document content on every page render.
- The system shall debounce or batch reading-position persistence during rapid page turns.
- The system shall avoid accumulating duplicate event listeners after rerendering or resizing.

### FR-04 全书搜索性能

- The system shall support incremental search results for large books.
- The system shall allow an in-progress book search to be cancelled when the user changes the keyword, closes the panel, or starts another search.
- The system shall render search results lazily so a large result set does not block the navigation panel.
- The system shall preserve existing search behavior, including replacement-rule compatibility and result navigation.

### FR-05 书库列表性能

- The system shall render only visible or near-visible book list items in large libraries.
- The system shall avoid per-book repeated directory scans for covers.
- The system shall avoid per-book repeated database queries for metadata and offline status when batch data is available.
- The system shall preserve the existing card, list, and cover view modes.
- The system shall keep selection, context menu, favorite state, progress display, shelf filtering, search filtering, and sorting behavior unchanged.

### FR-06 视图切换响应

- The system shall switch between list, card, and cover modes without reloading more data than required.
- The system shall retain scroll position or intentionally reset it according to existing user expectations.
- The system shall avoid full unnecessary remount churn when switching view mode.

### FR-07 笔记、书签、高亮列表性能

- The system shall avoid N+1 database reads when rendering note, highlight, bookmark, and card lists.
- The system shall support batch fetching full records by key.
- The system shall support pagination or virtualized rendering for large note and highlight lists.
- The system shall keep "show in book", edit, delete, tag filter, book filter, and sorting behavior unchanged.

### FR-08 数据库查询效率

- The system shall provide safe batch-query APIs for common read paths.
- The system shall support paginated reads where lists can grow large.
- The system shall use database indexes for high-frequency lookup fields such as book key, md5, bookKey, and timestamp where supported.
- The system shall keep browser storage behavior compatible with current localforage/local-file storage modes.

### FR-09 配置读取效率

- The system shall avoid repeated localStorage JSON parsing inside render loops for shared data such as favoriteBooks, deletedBooks, recordLocation, readingTime, and shelfList.
- The system shall pass cached read-only configuration snapshots to list items where appropriate.
- The system shall keep writes going through existing ConfigService paths so sync records remain correct.

### FR-10 启动性能

- The system shall not block initial UI availability on non-critical snapshot generation.
- The system shall run snapshot generation as a background or idle task.
- The system shall limit snapshot frequency to avoid repeated zip generation on every launch when unnecessary.

### FR-11 同步稳定性和效率

- The system shall avoid overlapping sync runs.
- The system shall use data-source-appropriate concurrency limits.
- The system shall avoid full list refreshes after sync when no related data changed.
- The system shall preserve existing sync conflict resolution and retry behavior.

### FR-12 导入性能

- The system shall avoid reading the same imported file into memory multiple times.
- The system shall provide progress visibility for folder or multi-file import.
- The system shall process multi-file import with bounded concurrency.
- The system shall prevent import optimizations from causing excessive memory usage.
- The system shall preserve duplicate detection by MD5 and existing import settings.

### FR-13 备份和恢复性能

- The system shall avoid loading all books into memory at once during backup.
- The system shall provide progress feedback for large backup and restore operations.
- The system shall perform large backup and restore writes in batches or streams where supported.
- The system shall preserve backup compatibility and data integrity.

### FR-14 Event Listener Lifecycle

- The system shall remove component-owned DOM and IPC listeners when components unmount.
- The system shall avoid anonymous listener callbacks where later cleanup is required.
- The system shall prevent duplicate listeners after route changes, window focus changes, reader reloads, or view rerenders.

### FR-15 Observability

- The system shall include lightweight timing logs or instrumentation for optimized flows during development.
- The system shall allow engineers to compare before/after metrics for startup, open book, view switch, search, import, sync, and backup.
- The system shall not expose noisy performance logs to normal users in production builds unless explicitly enabled.

## 5. Non-Functional Requirements

- Optimizations shall be backward compatible with existing user data.
- Optimizations shall support both Electron and Web modes unless a requirement explicitly applies to one platform only.
- Optimizations shall degrade gracefully when worker, streaming, or local-file APIs are unavailable.
- User-visible behavior shall remain stable unless the change is explicitly documented.
- The UI shall remain responsive during long-running operations.
- Large-operation memory usage shall be bounded and should not scale linearly with the full library size when avoidable.
- Any schema/index migration shall be idempotent.

## 6. Constraints / Dependencies

- The project uses Electron, React class components, Redux, TypeScript, and existing Kookit libraries.
- Some rendering and search behavior depends on `BookHelper` and `rendition` APIs from bundled Kookit assets.
- Electron and Web storage paths differ and must both be considered.
- Sync behavior depends on third-party cloud providers and existing `SyncHelper` behavior.
- Native module and packaging constraints should not be changed as part of performance work.

## 7. Assumptions

- Users expect repeated clicks on the same book to focus the existing reader, not create duplicate reader windows.
- Users may have large libraries, large PDFs, large TXT books, scanned PDFs, comics, and many notes/highlights.
- Some cloud providers enforce rate limits, so lower concurrency can improve real-world completion time.
- Existing list ordering, filtering, and sync record generation are part of current product behavior.

## 8. Open Questions

- Should the app allow multiple windows for the same book under any advanced setting, or should one-book-one-window always be enforced?
- What thresholds define a "large" book or "large" library for enabling extra progress UI and background processing?
- Should search indexes be persisted on disk, stored in memory, or generated per session?
- How much snapshot history is actually required by users?
- Should backup include all offline book files by default, or should there be a metadata-only backup option?

## 9. Verification Notes

- Verify repeated clicks on one book create only one reader instance.
- Verify different books can still be opened according to existing supported workflows.
- Verify opening a large PDF/TXT/comic keeps the manager UI responsive.
- Verify rapid page turns do not lose reading position and do not duplicate event listeners.
- Verify full-book search can show partial results and can be cancelled.
- Verify switching view modes in a large library does not freeze the UI.
- Verify note/highlight lists with many records load progressively and preserve sorting/filtering.
- Verify import of large folders reports progress and avoids duplicate imports.
- Verify sync does not start overlapping runs and still resolves conflicts correctly.
- Verify backup and restore complete successfully for large libraries without excessive memory usage.
- Verify Web mode, Electron mode, and portable Windows packaging remain functional.
