# Koodo Reader Windows Portable 打包指南

本文档记录 Windows 下将项目打包为可携带 `Koodo Reader.exe`（Portable 单文件）的完整流程，供后续重复执行。

## 1. 目标产物

- 单文件便携版：`dist/Koodo Reader-{version}-x64-Portable.exe`
- 解包版目录：`dist/win-unpacked/`

> 说明：Portable 版无需安装，双击即可运行，适合分发和测试。

## 2. 前置条件

- 操作系统：Windows 10 / Windows 11
- Node.js：`>= 20`
- 包管理器：`yarn`
- 依赖已安装：`yarn install`

可选检查命令：

```powershell
node -v
yarn -v
```

## 3. 标准打包流程（推荐）

在项目根目录执行以下步骤。

### Step 1: 清理旧构建产物

```powershell
if (Test-Path build) { cmd /c rmdir /s /q build }
if (Test-Path dist) { cmd /c rmdir /s /q dist }
if (Test-Path release) { cmd /c rmdir /s /q release }
```

### Step 2: 构建 React 生产资源（关闭 sourcemap 以减小体积）

```powershell
$env:GENERATE_SOURCEMAP='false'
yarn build
```

### Step 3: 打包为 Windows Portable 单文件 exe

```powershell
npx --no-install electron-builder --win portable --x64
```

## 4. 网络受限时的备用打包方式（重要）

若出现 `electron-builder-binaries` / `nsis` 下载超时（常见报错：`ERR_ELECTRON_BUILDER_CANNOT_EXECUTE`），使用镜像后重试：

```powershell
$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
npx --no-install electron-builder --win portable --x64
```

## 5. 打包完成后的检查

### 检查产物是否存在

```powershell
Get-ChildItem dist | Select-Object Name,Length,LastWriteTime
```

### 检查 Portable exe 信息

```powershell
Get-Item "dist\Koodo Reader-*-x64-Portable.exe" | Select-Object FullName,Length,LastWriteTime
```

## 6. 快速执行版（一次性命令）

```powershell
if (Test-Path build) { cmd /c rmdir /s /q build }; `
if (Test-Path dist) { cmd /c rmdir /s /q dist }; `
if (Test-Path release) { cmd /c rmdir /s /q release }; `
$env:GENERATE_SOURCEMAP='false'; `
yarn build; `
npx --no-install electron-builder --win portable --x64
```

若网络问题导致 Step 3 失败，再执行：

```powershell
$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
npx --no-install electron-builder --win portable --x64
```

## 7. 常见问题排查

### 1) `ERR_ELECTRON_BUILDER_CANNOT_EXECUTE`

- 现象：下载 `nsis-*.7z` 超时，打包中断
- 处理：设置 `ELECTRON_BUILDER_BINARIES_MIRROR` 后重试（见第 4 节）

### 2) `better-sqlite3` 相关构建问题

```powershell
yarn rebuild
```

然后重新执行第 3 步打包命令。

### 3) 想进一步减小体积

- 保持 `GENERATE_SOURCEMAP=false`
- 使用 `portable` 目标，避免额外安装包格式
- 清理旧 `build/dist/release` 目录后再打包

## 8. 分发建议

- 对外分发优先使用：`dist/Koodo Reader-{version}-x64-Portable.exe`
- 内部调试可直接运行：`dist/win-unpacked/Koodo Reader.exe`
