#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
目录树生成工具
- 输入文件夹路径，递归读取所有文件夹和文件
- 纯空格缩进的树形格式
- 文件名 + 文件大小
- 文件夹后附加 (子项数, 总大小)
- 总结信息放头部（文件夹数、文件数、耗时）
- 输出为 txt 文件，命名为 年月日时分秒-盘符.txt
- 生成在脚本所在目录
- 后台线程扫描 + 主线程进度条，防止卡死
- 迭代遍历，支持超长路径
"""

import os
import sys
import time
import threading
from datetime import datetime


# ════════════════════════════════════════════════════════════════════
#  排除名单 —— 名称在此列表中的文件夹或文件将被跳过，不扫描、不统计
#  按名称匹配（不区分大小写），例如 node_modules、$RECYCLE.BIN、.git
# ════════════════════════════════════════════════════════════════════
EXCLUDE_NAMES = {
    "node_modules",
    "$RECYCLE.BIN",
    ".git",
    ".svn",
    "__pycache__",
    ".DS_Store",
    "Thumbs.db",
    ".pnpm-store"
}


def is_excluded(name):
    """判断名称是否在排除名单中（不区分大小写）"""
    lower = name.lower()
    for ex in EXCLUDE_NAMES:
        if lower == ex.lower():
            return True
    return False


# ──────────────────────── 工具函数 ────────────────────────

def format_size(size_bytes):
    """将字节数转为可读格式"""
    if size_bytes < 1024:
        return f"{size_bytes} B"
    elif size_bytes < 1024 ** 2:
        return f"{size_bytes / 1024:.2f} KB"
    elif size_bytes < 1024 ** 3:
        return f"{size_bytes / (1024 ** 2):.2f} MB"
    elif size_bytes < 1024 ** 4:
        return f"{size_bytes / (1024 ** 3):.2f} GB"
    else:
        return f"{size_bytes / (1024 ** 4):.2f} TB"


def get_drive_letter(path):
    """从路径提取盘符，如 C:\\Users -> C"""
    drive = os.path.splitdrive(path)[0]
    if drive:
        return drive.replace(":", "").replace("\\", "").replace("/", "")
    return "UNKNOWN"


# ──────────────────────── 扫描统计 ────────────────────────

class ScanResult:
    """扫描结果容器"""
    def __init__(self):
        self.total_dirs = 0
        self.total_files = 0
        self.skipped = 0          # 被排除名单跳过的数量
        self.dir_stats = {}    # path -> {"size": 0, "dirs": 0, "files": 0}
        self.file_sizes = {}   # path -> size
        self.tree_order = []   # [(path, depth, is_dir)]
        self.done = False
        self.current_item = ""


def scan_directory(root_path, result):
    """
    后台线程执行：迭代遍历目录树，统计文件/文件夹信息和大小。
    使用两步累加，O(n) 完成大小统计。
    """
    stack = [(root_path, 0, True)]  # (path, depth, is_dir)

    while stack:
        current_path, depth, is_dir = stack.pop()
        result.tree_order.append((current_path, depth, is_dir))
        result.current_item = os.path.basename(current_path) or current_path

        if is_dir:
            if current_path not in result.dir_stats:
                result.dir_stats[current_path] = {"size": 0, "dirs": 0, "files": 0}

            try:
                entries = sorted(os.listdir(current_path))
            except (PermissionError, OSError):
                continue

            child_dirs = []
            child_files = []

            for entry in entries:
                # 跳过排除名单中的文件夹/文件
                if is_excluded(entry):
                    result.skipped += 1
                    continue

                full_path = os.path.join(current_path, entry)
                try:
                    is_directory = os.path.isdir(full_path)
                except (PermissionError, OSError):
                    continue

                if is_directory:
                    child_dirs.append((full_path, depth + 1, True))
                    result.total_dirs += 1
                    result.dir_stats[current_path]["dirs"] += 1
                else:
                    child_files.append((full_path, depth + 1, False))
                    result.total_files += 1
                    result.dir_stats[current_path]["files"] += 1
                    try:
                        result.file_sizes[full_path] = os.path.getsize(full_path)
                    except (PermissionError, OSError):
                        result.file_sizes[full_path] = 0

            # 文件夹排前面，文件排后面；逆序入栈保证正序出栈
            for item in reversed(child_files):
                stack.append(item)
            for item in reversed(child_dirs):
                stack.append(item)

    # ── 累加文件夹总大小 ──
    # 步骤1: 先把各文件夹直接子文件的大小加到该文件夹
    for path, depth, is_dir in result.tree_order:
        if not is_dir and depth > 0:
            parent = os.path.dirname(path)
            if parent in result.dir_stats:
                result.dir_stats[parent]["size"] += result.file_sizes.get(path, 0)

    # 步骤2: 再自底向上累加子文件夹大小到父文件夹
    # 按深度降序处理，确保子文件夹先于父文件夹被处理
    depth_map = {}  # depth -> [dir_paths]
    for path, depth, is_dir in result.tree_order:
        if is_dir and depth > 0:
            depth_map.setdefault(depth, []).append(path)

    for depth in sorted(depth_map.keys(), reverse=True):
        for dir_path in depth_map[depth]:
            parent = os.path.dirname(dir_path)
            if parent in result.dir_stats:
                result.dir_stats[parent]["size"] += result.dir_stats[dir_path]["size"]

    result.done = True


# ──────────────────────── 进度条 ────────────────────────

def show_progress(result, message="扫描中"):
    """主线程显示进度条，直到后台扫描完成"""
    spinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
    idx = 0
    while not result.done:
        item = result.current_item
        if len(item) > 40:
            item = "..." + item[-37:]
        line = f"\r{message} {spinner[idx % len(spinner)]}  文件夹: {result.total_dirs}  文件: {result.total_files}  跳过: {result.skipped}  | {item}"
        sys.stdout.write(line)
        sys.stdout.flush()
        idx += 1
        time.sleep(0.1)
    # 清除进度行
    sys.stdout.write("\r" + " " * 100 + "\r")
    sys.stdout.flush()


# ──────────────────────── 构建树文本 ────────────────────────

def build_tree_text(root_path, result, elapsed):
    """构建最终的 txt 文本内容"""
    lines = []

    # ── 头部总结 ──
    lines.append("=" * 60)
    lines.append(f"扫描目录: {root_path}")
    lines.append(f"文件夹数量: {result.total_dirs} 个")
    lines.append(f"文件数量: {result.total_files} 个")
    lines.append(f"跳过(排除名单): {result.skipped} 项")
    lines.append(f"耗时: {elapsed:.1f} 秒")
    lines.append("=" * 60)
    lines.append("")

    # ── 目录树 ──
    total_count = len(result.tree_order)
    for i, (path, depth, is_dir) in enumerate(result.tree_order):
        indent = "    " * depth
        name = os.path.basename(path) if depth > 0 else path

        if is_dir:
            info = result.dir_stats.get(path, {"size": 0, "dirs": 0, "files": 0})
            total_items = info["dirs"] + info["files"]
            if depth == 0:
                lines.append(f"{name}  ({total_items}项, {format_size(info['size'])})")
            else:
                lines.append(f"{indent}{name}  ({total_items}项, {format_size(info['size'])})")
        else:
            size = result.file_sizes.get(path, 0)
            lines.append(f"{indent}{name}  ({format_size(size)})")

        # 每 1000 项更新一次进度
        if i % 1000 == 0 and i > 0:
            pct = i / total_count * 100
            sys.stdout.write(f"\r构建中... {pct:.0f}% ({i}/{total_count})")
            sys.stdout.flush()

    sys.stdout.write("\r" + " " * 60 + "\r")
    sys.stdout.flush()

    return "\n".join(lines) + "\n"


# ──────────────────────── 主流程 ────────────────────────

def main():
    # 获取目标路径
    if len(sys.argv) > 1:
        target = sys.argv[1]
    else:
        target = input("请输入文件夹路径: ").strip().strip('"').strip("'")

    if not os.path.isdir(target):
        print(f"错误: 路径不存在或不是文件夹 -> {target}")
        return

    target = os.path.abspath(target)
    print(f"开始扫描: {target}")

    # ── 阶段 1: 后台线程扫描 + 主线程进度条 ──
    t0 = time.time()
    result = ScanResult()

    scan_thread = threading.Thread(target=scan_directory, args=(target, result), daemon=True)
    scan_thread.start()

    show_progress(result, "扫描中")
    scan_thread.join()

    elapsed = time.time() - t0
    print(f"扫描完成！文件夹: {result.total_dirs}  文件: {result.total_files}  跳过: {result.skipped}  耗时: {elapsed:.1f}秒")

    # ── 阶段 2: 构建文本 ──
    t2 = time.time()
    text_content = build_tree_text(target, result, elapsed)
    print(f"构建完成！耗时: {time.time() - t2:.1f}秒")

    # ── 写入文件 ──
    script_dir = os.path.dirname(os.path.abspath(__file__))
    now_str = datetime.now().strftime("%Y%m%d%H%M%S")
    drive = get_drive_letter(target)
    output_name = f"{now_str}-{drive}.txt"
    output_path = os.path.join(script_dir, output_name)

    with open(output_path, "w", encoding="utf-8") as f:
        f.write(text_content)

    print(f"\n已生成: {output_path}")
    print(f"总耗时: {time.time() - t0:.1f}秒")


if __name__ == "__main__":
    main()
