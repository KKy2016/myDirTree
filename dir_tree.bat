@echo off
chcp 65001 >nul 2>&1
set "BAT_DIR=%~dp0"
set "BAT_ARGS=%*"

REM ── 如果没有传参数，让用户在 CMD 窗口输入路径 ──
if "%BAT_ARGS%"=="" (
    echo ============================================
    echo   目录树生成工具
    echo ============================================
    set /p "BAT_ARGS=请输入文件夹路径: "
)

if "%BAT_ARGS%"=="" (
    echo 未输入路径，程序退出。
    echo.
    pause
    exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=[IO.File]::ReadAllText('%~f0',[Text.Encoding]::UTF8);$m='#'+'PS_START'+'#';$i=$c.IndexOf($m);if($i -ge 0){iex $c.Substring($i+$m.Length)}"

echo.
echo 按任意键关闭窗口...
pause >nul
exit /b
#PS_START#
# ============================================================
#  目录树生成工具 (Windows Bat + PowerShell 混合版)
#  - 无需安装 Python / Node.js，Windows 7+ 自带 PowerShell 即可运行
#  - 所有功能与 dir_tree.py / dir_tree.js 完全一致
#  - 双击 bat 文件或命令行传参均可使用
# ============================================================

# ════════════════════════════════════════════════════════════
#  排除名单配置 —— 在这里添加要跳过的文件夹或文件名（不区分大小写）
#  匹配的是名称（basename），不是完整路径
# ════════════════════════════════════════════════════════════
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

function IsExcluded($name) {
    return $ExcludeSet.ContainsKey($name.ToLower())
}

# ──────────────────────── 工具函数 ────────────────────────

function FormatSize($bytes) {
    if ($bytes -lt 1024) { return "$bytes B" }
    elseif ($bytes -lt 1048576) { return ('{0:N2} KB' -f ($bytes / 1024)) }
    elseif ($bytes -lt 1073741824) { return ('{0:N2} MB' -f ($bytes / 1048576)) }
    elseif ($bytes -lt 1099511627776) { return ('{0:N2} GB' -f ($bytes / 1073741824)) }
    else { return ('{0:N2} TB' -f ($bytes / 1099511627776)) }
}

function GetDriveLetter($p) {
    if ($p -match '^([a-zA-Z]):[\\\/]') { return $Matches[1] }
    return 'UNKNOWN'
}

# ──────────────────────── 获取目标路径 ────────────────────────

$target = $env:BAT_ARGS
if (-not $target -or $target.Trim() -eq '') {
    Write-Host "错误: 未提供文件夹路径"
    exit 1
}
$target = $target.Trim().Trim('"').Trim("'")

if (-not (Test-Path -LiteralPath $target -PathType Container)) {
    Write-Host "错误: 路径不存在或不是文件夹 -> $target"
    exit 1
}

$target = (Resolve-Path -LiteralPath $target).Path
Write-Host "开始扫描: $target"

# ──────────────────────── 阶段1: 迭代扫描 ────────────────────────

$t0 = Get-Date

$treeOrder = New-Object System.Collections.ArrayList
$dirStats = @{}       # path -> @{S=size; D=dirs; F=files}
$fileSizes = @{}      # path -> size
$totalDirs = 0
$totalFiles = 0
$skipped = 0

$spinner = @('|', '/', '-', '\')
$spinIdx = 0
$progCounter = 0

$stack = New-Object System.Collections.Stack
$stack.Push(@{ P = $target; D = 0; I = $true })

while ($stack.Count -gt 0) {
    $item = $stack.Pop()
    $curPath = $item.P
    $depth = $item.D
    $isDir = $item.I

    [void]$treeOrder.Add(@{ P = $curPath; D = $depth; I = $isDir })
    $curItem = [System.IO.Path]::GetFileName($curPath)
    if (-not $curItem) { $curItem = $curPath }

    if ($isDir) {
        if (-not $dirStats.ContainsKey($curPath)) {
            $dirStats[$curPath] = @{ S = 0; D = 0; F = 0 }
        }

        try {
            $entries = [System.IO.Directory]::GetFileSystemEntries($curPath)
        } catch {
            continue
        }
        [Array]::Sort($entries)

        $childDirs = New-Object System.Collections.ArrayList
        $childFiles = New-Object System.Collections.ArrayList

        foreach ($entry in $entries) {
            $entryName = [System.IO.Path]::GetFileName($entry)

            # 跳过排除名单
            if (IsExcluded $entryName) {
                $skipped++
                continue
            }

            if ([System.IO.Directory]::Exists($entry)) {
                [void]$childDirs.Add(@{ P = $entry; D = ($depth + 1); I = $true })
                $totalDirs++
                $dirStats[$curPath].D++
            } else {
                $fsize = 0
                try { $fsize = (New-Object System.IO.FileInfo($entry)).Length } catch {}
                [void]$childFiles.Add(@{ P = $entry; D = ($depth + 1); I = $false })
                $totalFiles++
                $dirStats[$curPath].F++
                $fileSizes[$entry] = $fsize
            }
        }

        # 文件夹排前面，文件排后面；逆序入栈保证正序出栈
        for ($i = $childFiles.Count - 1; $i -ge 0; $i--) { $stack.Push($childFiles[$i]) }
        for ($i = $childDirs.Count - 1; $i -ge 0; $i--) { $stack.Push($childDirs[$i]) }
    }

    # 进度条：每 100 项刷新一次
    $progCounter++
    if ($progCounter -ge 100) {
        $progCounter = 0
        $disp = $curItem
        if ($disp.Length -gt 40) { $disp = '...' + $disp.Substring($disp.Length - 37) }
        Write-Host -NoNewline ("`r扫描中 {0}  文件夹: {1}  文件: {2}  跳过: {3}  | {4}   " -f $spinner[$spinIdx % 4], $totalDirs, $totalFiles, $skipped, $disp)
        $spinIdx++
    }
}

# 清除进度行
Write-Host -NoNewline ("`r" + (' ' * 100) + "`r")

$elapsed = ((Get-Date) - $t0).TotalSeconds
Write-Host ("扫描完成！文件夹: {0}  文件: {1}  跳过: {2}  耗时: {3:F1}秒" -f $totalDirs, $totalFiles, $skipped, $elapsed)

# ──────────────────────── 阶段2: 累加文件夹大小 ────────────────────────

# 步骤1: 先把各文件夹直接子文件的大小加到该文件夹
foreach ($item in $treeOrder) {
    if (-not $item.I -and $item.D -gt 0) {
        $parent = [System.IO.Path]::GetDirectoryName($item.P)
        if ($dirStats.ContainsKey($parent)) {
            $dirStats[$parent].S += $fileSizes[$item.P]
        }
    }
}

# 步骤2: 再自底向上累加子文件夹大小到父文件夹
$depthMap = @{}
foreach ($item in $treeOrder) {
    if ($item.I -and $item.D -gt 0) {
        if (-not $depthMap.ContainsKey($item.D)) {
            $depthMap[$item.D] = New-Object System.Collections.ArrayList
        }
        [void]$depthMap[$item.D].Add($item.P)
    }
}

$sortedDepths = $depthMap.Keys | Sort-Object -Descending
foreach ($d in $sortedDepths) {
    foreach ($dp in $depthMap[$d]) {
        $parent = [System.IO.Path]::GetDirectoryName($dp)
        if ($dirStats.ContainsKey($parent)) {
            $dirStats[$parent].S += $dirStats[$dp].S
        }
    }
}

# ──────────────────────── 阶段3: 构建文本 ────────────────────────

$t2 = Get-Date
$lines = New-Object System.Collections.ArrayList

# 头部总结
[void]$lines.Add(('=' * 60))
[void]$lines.Add("扫描目录: $target")
[void]$lines.Add("文件夹数量: $totalDirs 个")
[void]$lines.Add("文件数量: $totalFiles 个")
[void]$lines.Add("跳过(排除名单): $skipped 项")
[void]$lines.Add(("耗时: {0:F1} 秒" -f $elapsed))
[void]$lines.Add(('=' * 60))
[void]$lines.Add('')

# 目录树
$totalCount = $treeOrder.Count
for ($i = 0; $i -lt $totalCount; $i++) {
    $item = $treeOrder[$i]
    $indent = '    ' * $item.D
    if ($item.D -gt 0) {
        $name = [System.IO.Path]::GetFileName($item.P)
    } else {
        $name = $item.P
    }

    if ($item.I) {
        $info = $dirStats[$item.P]
        if (-not $info) { $info = @{ S = 0; D = 0; F = 0 } }
        $totalItems = $info.D + $info.F
        [void]$lines.Add(("{0}{1}  ({2}项, {3})" -f $indent, $name, $totalItems, (FormatSize $info.S)))
    } else {
        $sz = $fileSizes[$item.P]
        if (-not $sz) { $sz = 0 }
        [void]$lines.Add(("{0}{1}  ({2})" -f $indent, $name, (FormatSize $sz)))
    }

    # 每 1000 项更新一次进度
    if ($i % 1000 -eq 0 -and $i -gt 0) {
        $pct = [math]::Round($i / $totalCount * 100)
        Write-Host -NoNewline ("`r构建中... {0}% ({1}/{2})   " -f $pct, $i, $totalCount)
    }
}

Write-Host -NoNewline ("`r" + (' ' * 60) + "`r")

$textContent = ($lines -join "`n") + "`n"
$buildElapsed = ((Get-Date) - $t2).TotalSeconds
Write-Host ("构建完成！耗时: {0:F1}秒" -f $buildElapsed)

# ──────────────────────── 写入文件 ────────────────────────

$scriptDir = $env:BAT_DIR
if (-not $scriptDir) { $scriptDir = (Get-Location).Path }
$scriptDir = $scriptDir.TrimEnd('\')

$now = Get-Date
$nowStr = '{0:yyyyMMddHHmmss}' -f $now
$drive = GetDriveLetter $target
$outputName = "$nowStr-$drive.txt"
$outputPath = [System.IO.Path]::Combine($scriptDir, $outputName)

[System.IO.File]::WriteAllText($outputPath, $textContent, [System.Text.Encoding]::UTF8)

Write-Host ""
Write-Host "已生成: $outputPath"
Write-Host ("总耗时: {0:F1}秒" -f (((Get-Date) - $t0).TotalSeconds))
