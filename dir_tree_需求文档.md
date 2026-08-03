# dir_tree 目录树生成工具 — 需求文档

> **版本：** v1.2  
> **更新日期：** 2026-08-03  
> **涉及文件：** `dir_tree.py`（Python 版）、`dir_tree.js`（Node.js 版）、`dir_tree.bat`（Windows Bat 版）

---

## 目录

1. [项目概述](#1-项目概述)
2. [功能需求](#2-功能需求)
3. [输出文件格式规范](#3-输出文件格式规范)
4. [控制台输出规范](#4-控制台输出规范)
5. [排除名单配置](#5-排除名单配置)
6. [技术实现](#6-技术实现)
7. [使用方式](#7-使用方式)
8. [异常处理](#8-异常处理)
9. [版本演进记录](#9-版本演进记录)

---

## 1. 项目概述

### 1.1 工具定位

`dir_tree` 是一个命令行目录树生成工具，输入一个文件夹路径，递归扫描其下所有子文件夹和文件，生成一个带缩进的树形结构 txt 文件，包含文件名、文件大小、文件夹子项数和总大小等统计信息。

### 1.2 三个版本

| 版本 | 文件 | 运行时 | 第三方依赖 |
|------|------|--------|------------|
| Python | `dir_tree.py` | Python 3.x | 无（纯标准库） |
| Node.js | `dir_tree.js` | Node.js 14+ | 无（纯内置模块） |
| **Windows Bat** | **`dir_tree.bat`** | **Windows 7+ 自带 PowerShell** | **无（无需安装任何运行时）** |

三个版本功能完全一致，输出格式完全相同，可任选其一使用。

> **推荐：** 如果目标机器没有安装 Python 或 Node.js，直接使用 `dir_tree.bat`，双击即可运行。

### 1.3 典型使用场景

- 扫描 C 盘 / D 盘大目录，文件路径特别长、文件特别多时不卡死
- 排除 `node_modules`、`$RECYCLE.BIN`、`.git` 等不需要的文件夹，加速扫描
- 生成目录结构文档，用于项目归档、磁盘空间分析

---

## 2. 功能需求

### 2.1 输入

| 编号 | 需求 | 说明 |
|------|------|------|
| F-01 | 命令行参数输入 | `python dir_tree.py "D:\path"` / `node dir_tree.js "D:\path"` / `dir_tree.bat "D:\path"` |
| F-02 | 交互式输入 | 无参数运行时，提示用户输入路径 |
| F-03 | 路径自动引号去除 | 用户输入带引号的路径时自动去除 `"` 和 `'` |
| F-04 | 路径验证 | 路径不存在或不是文件夹时报错退出 |

### 2.2 扫描

| 编号 | 需求 | 说明 |
|------|------|------|
| F-05 | 递归遍历 | 读取目标文件夹下所有子文件夹和文件 |
| F-06 | 迭代遍历（非递归） | 使用栈结构，防止超深目录递归栈溢出 |
| F-07 | 文件夹优先排序 | 同一层级中，文件夹排在前面，文件排在后面 |
| F-08 | 名称字母排序 | 同类型内按名称字母顺序排列 |
| F-09 | 排除名单 | 跳过 `EXCLUDE_NAMES` 中配置的文件夹/文件名（详见第 5 节） |

### 2.3 文件信息

| 编号 | 需求 | 说明 |
|------|------|------|
| F-10 | 文件大小 | 每个文件后显示大小，自动转为 B/KB/MB/GB/TB |
| F-11 | 文件夹子项数 | 每个文件夹后显示直接子项总数（子文件夹数 + 子文件数） |
| F-12 | 文件夹总大小 | 每个文件夹后显示其所有内容的总大小（递归累加） |
| F-13 | 大小格式化 | < 1KB 显示 B；< 1MB 显示 KB；< 1GB 显示 MB；< 1TB 显示 GB；≥ 1TB 显示 TB，均保留两位小数 |

### 2.4 输出格式

| 编号 | 需求 | 说明 |
|------|------|------|
| F-14 | 纯空格缩进 | 每层级缩进 4 个空格，不使用 `├──` `└──` `│` 等连接线符号 |
| F-15 | 文件夹无后缀 | 文件夹名称不加 `/` 或 `\` 后缀，直接显示名称 |
| F-16 | 头部总结 | txt 文件头部包含扫描目录、文件夹数量、文件数量、跳过数量、耗时 |
| F-17 | 总结分隔线 | 头部总结上下用 `=` × 60 分隔 |

### 2.5 输出文件命名与位置

| 编号 | 需求 | 说明 |
|------|------|------|
| F-18 | 文件名格式 | `年月日时分秒-盘符.txt`，如 `20260803195511-C.txt` |
| F-19 | 盘符提取 | 从目标路径提取盘符字母（C/D/E...），非 Windows 路径为 `UNKNOWN` |
| F-20 | 输出位置 | 生成在脚本文件所在目录（`dir_tree.py` / `dir_tree.js` / `dir_tree.bat` 同级） |
| F-21 | 编码 | UTF-8 编码写入，确保中文和特殊字符正常 |

### 2.6 性能与容错

| 编号 | 需求 | 说明 |
|------|------|------|
| F-22 | 防卡死 | 扫描在后台线程/异步执行（Bat 版每 100 项刷新进度），主线程显示进度条，互不阻塞 |
| F-23 | 进度条 | 单行 `\r` 刷新，显示 spinner + 文件夹数 + 文件数 + 跳过数 + 当前扫描项（Bat 版用 `|/-\` ASCII spinner） |
| F-24 | 权限异常处理 | 遇到无权限目录时跳过，不中断扫描 |
| F-25 | 超长路径支持 | 路径过长时正常工作（迭代遍历无递归深度限制） |
| F-26 | 大小累加性能 | O(n) 两步法累加文件夹大小，不使用 O(n²) 嵌套循环 |

---

## 3. 输出文件格式规范

### 3.1 文件结构

生成的 txt 文件由两个区域组成：

```
┌──────────────────────────────────┐
│         头部总结区                │
│  （扫描目录、数量统计、耗时）      │
├──────────────────────────────────┤
│         空行分隔                  │
├──────────────────────────────────┤
│         目录树区                  │
│  （带缩进的树形结构）              │
└──────────────────────────────────┘
```

### 3.2 头部总结区格式

```
============================================================
扫描目录: C:/Users/Administrator/WorkBuddy/2026-08-03-19-29-23
文件夹数量: 2 个
文件数量: 3 个
跳过(排除名单): 1 项
耗时: 0.2 秒
============================================================
```

- 分隔线：`=` × 60
- 统计项不包含根目录本身
- 跳过数统计被 `EXCLUDE_NAMES` 排除的文件夹/文件总数

### 3.3 目录树区格式

**根目录行（depth=0）：**
```
C:/Users/Administrator/WorkBuddy/2026-08-03-19-29-23  (5项, 247.38 KB)
```

**文件夹行（depth>0）：**
```
    .workbuddy  (1项, 1.15 KB)
        memory  (1项, 1.15 KB)
```

**文件行：**
```
            2026-08-03.md  (1.15 KB)
    dir_tree.py  (5.23 KB)
    dir_tree.js  (4.87 KB)
```

**格式规则：**
- 缩进：`"    " * depth`（每层 4 个空格）
- 文件夹：`{缩进}{名称}  ({子项数}项, {总大小})`
- 文件：`{缩进}{名称}  ({大小})`
- 根目录：显示完整路径而非 basename
- 名称与统计信息之间为两个空格

### 3.4 完整示例

```
============================================================
扫描目录: C:/Users/Administrator/.workbuddy/binaries/node/versions/22.22.2
文件夹数量: 0 个
文件数量: 15 个
跳过(排除名单): 1 项
耗时: 0.1 秒
============================================================

C:/Users/Administrator/.workbuddy/binaries/node/versions/22.22.2  (15项, 83.29 MB)
    .extracted  (133 B)
    CHANGELOG.md  (53.05 KB)
    LICENSE  (144.74 KB)
    README.md  (42.23 KB)
    corepack  (334 B)
    corepack.cmd  (218 B)
    install_tools.bat  (3.02 KB)
    node.exe  (83.04 MB)
    nodevars.bat  (702 B)
    npm  (2.02 KB)
    npm.cmd  (538 B)
    npm.ps1  (1.66 KB)
    npx  (2.02 KB)
    npx.cmd  (538 B)
    npx.ps1  (1.66 KB)
```

> 注：上述示例中 `node_modules` 文件夹被排除名单跳过，因此跳过数为 1。

---

## 4. 控制台输出规范

### 4.1 扫描阶段进度条

扫描过程中，控制台单行刷新显示进度：

```
扫描中 ⠹  文件夹: 415  文件: 1545  跳过: 3  | ...pacote
```

**格式：**
```
\r{消息} {spinner}  文件夹: {N}  文件: {N}  跳过: {N}  | {当前项名}
```

- **spinner 字符循环：** `⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏`（每 100ms 刷新一次）
- **当前项名：** 超过 40 字符时截断为 `...` + 最后 37 字符
- **扫描完成后：** 清除进度行，打印总结

### 4.2 构建阶段进度

构建 txt 文本时，每 1000 项更新一次百分比：

```
构建中... 32% (800/2540)
```

### 4.3 完成输出

```
扫描完成！文件夹: 0  文件: 15  跳过: 1  耗时: 0.1秒
构建完成！耗时: 0.0秒

已生成: C:\Users\Administrator\WorkBuddy\2026-08-03-19-29-23\20260803215023-C.txt
总耗时: 0.1秒
```

---

## 5. 排除名单配置

### 5.1 功能说明

在程序文件头部定义一个排除名单（`EXCLUDE_NAMES`），扫描时遇到名称匹配的文件夹或文件直接跳过，不扫描、不统计、不出现在输出目录树中。

### 5.2 配置位置

**Python 版（`dir_tree.py`）：**

```python
EXCLUDE_NAMES = {
    "node_modules",
    "$RECYCLE.BIN",
    ".git",
    ".svn",
    "__pycache__",
    ".DS_Store",
    "Thumbs.db",
}
```

**Node.js 版（`dir_tree.js`）：**

```javascript
const EXCLUDE_NAMES = [
    "node_modules",
    "$RECYCLE.BIN",
    ".git",
    ".svn",
    "__pycache__",
    ".DS_Store",
    "Thumbs.db",
];
```

**Windows Bat 版（`dir_tree.bat`）：**

```powershell
# 在 #PS_START# 标记之后的 PowerShell 代码中
$ExcludeNames = @(
    'node_modules'
    '$RECYCLE.BIN'
    '.git'
    '.svn'
    '__pycache__'
    '.DS_Store'
    'Thumbs.db'
)
$ExcludeSet = @{}
foreach ($n in $ExcludeNames) { $ExcludeSet[$n.ToLower()] = $true }
```

### 5.3 匹配规则

| 规则 | 说明 |
|------|------|
| 匹配对象 | 文件/文件夹的 basename（不含路径），如 `node_modules` |
| 大小写 | **不区分大小写**，`Node_Modules` 和 `node_modules` 都会被跳过 |
| 匹配层级 | 所有层级生效，不仅限于顶层 |
| 默认排除项 | `node_modules`、`$RECYCLE.BIN`、`.git`、`.svn`、`__pycache__`、`.DS_Store`、`Thumbs.db` |

### 5.4 自定义排除项

用户可以直接编辑 `EXCLUDE_NAMES` 集合/数组，添加或删除名称：

```python
# Python — 添加新排除项
EXCLUDE_NAMES = {
    "node_modules",
    "$RECYCLE.BIN",
    ".git",
    "dist",          # 新增
    "build",         # 新增
    ".next",         # 新增
}
```

### 5.5 跳过统计

- 被排除的项计入 `result.skipped` 计数器
- 头部总结区显示：`跳过(排除名单): N 项`
- 进度条实时显示跳过数：`跳过: N`
- 控制台完成输出包含跳过数：`跳过: N`

---

## 6. 技术实现

### 6.1 三版技术对照

| 维度 | Python (`dir_tree.py`) | Node.js (`dir_tree.js`) | Windows Bat (`dir_tree.bat`) |
|------|------------------------|-------------------------|------------------------------|
| 运行时 | Python 3.x | Node.js 14+ | Windows 7+ 自带 PowerShell |
| 文件操作 | `os.listdir` / `os.path.isdir` / `os.path.getsize` | `fs.readdirSync` / `fs.statSync` | `[IO.Directory]::GetFileSystemEntries` / `[IO.FileInfo]` |
| 异步模型 | `threading.Thread` 后台线程 + 主线程 `time.sleep` 轮询 | `async/await` + `setImmediate` 每 200 项 yield | 每 100 项刷新进度（单线程） |
| 进度条 | `sys.stdout.write("\r...")` + `time.sleep(0.1)` | `setInterval(callback, 100)` | `Write-Host -NoNewline "\r..."` |
| spinner | Unicode 盲文点 `⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏` | 同 Python | ASCII `|/-\`（兼容性好） |
| 路径处理 | `os.path.join` / `os.path.dirname` / `os.path.basename` | `path.join` / `path.dirname` / `path.basename` | `[IO.Path]::GetFileName` / `[IO.Path]::GetDirectoryName` |
| 盘符提取 | `os.path.splitdrive()` | 正则 `/^([a-zA-Z]):[\\\/]/` | 正则 `^([a-zA-Z]):[\\\/]` |
| 排除名单 | `set` + 大小写不敏感比较 | `Set` + 预处理小写集合 | `Hashtable` + 预处理小写键 |
| 时间戳 | `datetime.now().strftime("%Y%m%d%H%M%S")` | `new Date()` + `padStart` | `Get-Date` + `'{0:yyyyMMddHHmmss}'` |
| 编码写入 | `open(path, "w", encoding="utf-8")` | `fs.writeFileSync(path, content, "utf-8")` | `[IO.File]::WriteAllText(path, content, [Text.Encoding]::UTF8)` |
| 混合文件技术 | — | — | Bat 头部 + `#PS_START#` 标记分隔 PowerShell 代码 |
| 第三方依赖 | 无 | 无 | 无 |

### 6.2 文件夹大小累加算法（两步法 O(n)）

```
步骤 1: 遍历所有文件，将文件大小累加到其直接父文件夹
    for each file in tree_order:
        parent = dirname(file.path)
        dir_stats[parent].size += file.size

步骤 2: 按深度降序遍历所有文件夹，将子文件夹大小累加到父文件夹
    for depth in sorted(depths, reverse=True):
        for dir in dirs_at_depth[depth]:
            parent = dirname(dir.path)
            dir_stats[parent].size += dir_stats[dir].size
```

**为什么需要两步：**
- 必须先执行步骤 1（文件大小 → 文件夹），再执行步骤 2（子文件夹 → 父文件夹）
- 如果顺序反了，子文件夹还没累加完自己的文件大小就传给父文件夹，会导致大小为 0

**为什么按深度降序：**
- 确保最深的子文件夹先被处理，其大小先计算完毕
- 然后逐层向上累加，保证父文件夹拿到的是子文件夹的完整大小

### 6.3 迭代遍历流程

```
stack = [(root, depth=0, is_dir=True)]

while stack not empty:
    pop (current, depth, is_dir)
    add to tree_order
    if is_dir:
        list entries, split into child_dirs and child_files
        skip entries in EXCLUDE_NAMES
        push child_files (reversed) → ensures files come first on pop
        push child_dirs (reversed)  → ensures dirs come after files on pop
```

### 6.5 Bat 版混合文件原理

`dir_tree.bat` 是一个 **Bat + PowerShell 混合文件**，利用 Windows 原生 CMD 和 PowerShell 实现零安装运行：

```
┌─────────────────────────────────────────────────────┐
│ Bat 头部（CMD 解释执行）                              │
│  @echo off                                          │
│  chcp 65001                    ← 设置 UTF-8 控制台   │
│  set "BAT_DIR=%~dp0"           ← 保存脚本目录        │
│  set "BAT_ARGS=%*"             ← 保存命令行参数      │
│  powershell -Command "..."     ← 读取自身并执行 PS   │
│  exit /b                       ← 退出 Bat            │
├─────────────────────────────────────────────────────┤
│ #PS_START#                     ← 标记分隔线          │
├─────────────────────────────────────────────────────┤
│ PowerShell 代码（被 powershell -Command 执行）       │
│  $ExcludeNames = @(...)                             │
│  ... 完整扫描逻辑 ...                                │
└─────────────────────────────────────────────────────┘
```

**关键技巧：**
1. **标记拼接** — Bat 命令行中用 `'#'+'PS_START'+'#'` 拼接标记字符串，避免 `IndexOf` 误匹配命令行中的字面量
2. **自读取执行** — `powershell -Command` 读取 bat 文件自身内容，截取 `#PS_START#` 之后的代码，用 `Invoke-Expression` 执行
3. **环境变量传参** — Bat 通过 `BAT_DIR` 和 `BAT_ARGS` 环境变量将脚本目录和命令行参数传递给 PowerShell
4. **UTF-8 编码** — `chcp 65001` 设置控制台编码，`[Text.Encoding]::UTF8` 确保文件读写正确

| 测试目录 | 文件夹数 | 文件数 | 跳过数 | Python 耗时 | Node.js 耗时 | Bat 耗时 |
|----------|----------|--------|--------|-------------|--------------|----------|
| 工作空间（小） | 2 | 4 | 0 | 0.2 秒 | 0.1 秒 | 0.1 秒 |
| Node.js 安装目录（中） | 507 | 2033 | 1 | 0.5 秒 | 0.4 秒 | 1.2 秒 |

> Node.js 版略快的原因：`fs.statSync` 一次调用同时获取 `isDirectory` 和 `size`，而 Python 需要分别调用 `os.path.isdir` 和 `os.path.getsize`。  
> Bat 版略慢的原因：PowerShell 的 `[IO.Directory]::GetFileSystemEntries` + `[IO.Directory]::Exists` 两次调用，且 PowerShell 解释器本身开销大于 Node.js V8 引擎。

---

## 7. 使用方式

### 7.1 Python 版

```bash
# 方式一：命令行参数
python dir_tree.py "C:\Users\Administrator\WorkBuddy\2026-08-03-19-29-23"

# 方式二：交互输入
python dir_tree.py
# 请输入文件夹路径: C:\Users\Administrator\WorkBuddy\2026-08-03-19-29-23
```

### 7.2 Node.js 版

```bash
# 方式一：命令行参数
node dir_tree.js "C:\Users\Administrator\WorkBuddy\2026-08-03-19-29-23"

# 方式二：交互输入
node dir_tree.js
# 请输入文件夹路径: C:\Users\Administrator\WorkBuddy\2026-08-03-19-29-23
```

### 7.3 Windows Bat 版（推荐 — 无需安装任何运行时）

```bash
# 方式一：命令行参数
dir_tree.bat "C:\Users\Administrator\WorkBuddy\2026-08-03-19-29-23"

# 方式二：双击运行（交互输入）
# 双击 dir_tree.bat，在弹出窗口中输入路径

# 方式三：在 CMD 中交互输入
dir_tree.bat
# 请输入文件夹路径: C:\Users\Administrator\WorkBuddy\2026-08-03-19-29-23
```

> **注意：** Bat 版使用 Windows 自带的 PowerShell（Windows 7+ 预装），无需安装 Python 或 Node.js。

### 7.4 输出结果

运行后，在脚本所在目录生成 txt 文件，如：

```
20260803215023-C.txt
```

---

## 8. 异常处理

| 异常场景 | 处理策略 | 用户可见行为 |
|----------|----------|-------------|
| 路径不存在 | 检查 `os.path.isdir` / `fs.statSync` / `Test-Path` | 打印错误信息，程序退出 |
| 路径不是文件夹 | 同上 | 同上 |
| 无权限访问目录 | `try/except` / `try/catch` 捕获 | 跳过该目录，继续扫描其他目录 |
| 文件大小获取失败 | `try/except` / `try/catch` 捕获 | 文件大小记为 0 |
| 超长路径 | 迭代遍历无递归深度限制 | 正常工作 |
| 排除名单匹配 | `is_excluded()` / `isExcluded()` / `IsExcluded()` 检查 | 跳过该项，计入 skipped 计数 |
| PowerShell 执行策略限制 | Bat 版使用 `-ExecutionPolicy Bypass` 参数 | 自动绕过，不影响运行 |

---

## 9. 版本演进记录

### v0.1 — 基础版

- 输入文件夹路径，递归读取所有文件夹和文件
- 树形格式带 `├──` `└──` `│` 连接线
- 文件名 + 文件大小
- 打印到控制台

### v0.2 — 输出为文件

- 不再打印到控制台，改为写入 txt 文件
- 输出文件自动生成在目标文件夹同级目录

### v0.3 — 命名与位置

- 文件名格式改为 `年月日时分秒-盘符.txt`
- 生成位置改为脚本所在目录
- 头部总结（文件夹数、文件数）放在 txt 文件最前面

### v0.4 — 空格缩进

- 去掉 `├──` `└──` `│` 连接线符号
- 改用每层 4 个空格缩进
- 文件夹名不加 `/` 后缀

### v0.5 — 防卡死 + 进度条

- 扫描放后台线程（Python）/ 异步（Node.js），主线程显示进度条
- 递归改为迭代遍历（栈结构），防止栈溢出
- 超长路径正常工作
- 权限异常全程捕获，跳过继续

### v0.6 — 文件夹大小

- 每个文件夹后附加 `(子项数, 总大小)`
- 两步法 O(n) 累加文件夹大小
- 修复大小累加顺序 bug（先加文件大小，再自底向上累加子文件夹）

### v0.7 — Node.js 版

- 新增 `dir_tree.js`，Python 版的完整移植
- 所有功能一致，输出格式完全相同
- `fs.statSync` 一次调用同时获取 `isDirectory` + `size`

### v1.0 — 需求文档

- 整理 `dir_tree_需求文档.md`
- 24 条功能需求编号（F-01 ~ F-24）
- 输出格式规范、技术实现对照、算法说明

### v1.1 — 排除名单

- **新增 `EXCLUDE_NAMES` 排除名单配置**（文件头部醒目位置）
- 默认排除：`node_modules`、`$RECYCLE.BIN`、`.git`、`.svn`、`__pycache__`、`.DS_Store`、`Thumbs.db`
- 匹配规则：按 basename 匹配，不区分大小写，所有层级生效
- 头部总结新增 `跳过(排除名单): N 项`
- 进度条新增跳过数显示
- 用户可自行编辑排除名单添加/删除名称
- 需求文档新增第 5 节「排除名单配置」，功能需求新增 F-09、F-25 等

### v1.2 — Windows Bat 版（当前版本）

- **新增 `dir_tree.bat`** — Bat + PowerShell 混合文件，无需安装 Python / Node.js
- 利用 Windows 7+ 自带 PowerShell，双击 .bat 即可运行
- 混合文件技术：Bat 头部 + `#PS_START#` 标记分隔 PowerShell 代码
- 标记拼接技巧避免 `IndexOf` 误匹配命令行中的字面量
- 环境变量 `BAT_DIR` / `BAT_ARGS` 传参
- `chcp 65001` 设置 UTF-8 控制台编码
- `[IO.Directory]::GetFileSystemEntries` + `[Array]::Sort` 高性能遍历
- ASCII spinner `|/-\` 替代 Unicode 盲文点，兼容性更好
- 所有功能与 Python / Node.js 版完全一致
- 需求文档更新至三版对照，新增第 6.5 节「Bat 版混合文件原理」
