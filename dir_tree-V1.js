#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 目录树生成工具 (Node.js 版)
 * - 输入文件夹路径，递归读取所有文件夹和文件
 * - 纯空格缩进的树形格式
 * - 文件名 + 文件大小
 * - 文件夹后附加 (子项数, 总大小)
 * - 总结信息放头部（文件夹数、文件数、耗时）
 * - 输出为 txt 文件，命名为 年月日时分秒-盘符.txt
 * - 生成在脚本所在目录
 * - 异步扫描 + 进度条，防止卡死
 * - 迭代遍历，支持超长路径
 */

"use strict";

const fs = require("fs");
const path = require("path");
const readline = require("readline");


// ════════════════════════════════════════════════════════════════════
//  排除名单 —— 名称在此列表中的文件夹或文件将被跳过，不扫描、不统计
//  按名称匹配（不区分大小写），例如 node_modules、$RECYCLE.BIN、.git
// ════════════════════════════════════════════════════════════════════
const EXCLUDE_NAMES = [
    "node_modules",
    "$RECYCLE.BIN",
    ".git",
    ".svn",
    "__pycache__",
    ".DS_Store",
    "Thumbs.db",
    ".pnpm-store"
];

// 预构建小写 Set 加速查找
const _excludeLower = new Set(EXCLUDE_NAMES.map((n) => n.toLowerCase()));

function isExcluded(name) {
    return _excludeLower.has(name.toLowerCase());
}


// ──────────────────────── 工具函数 ────────────────────────

function formatSize(sizeBytes) {
    if (sizeBytes < 1024) return `${sizeBytes} B`;
    if (sizeBytes < 1024 ** 2) return `${(sizeBytes / 1024).toFixed(2)} KB`;
    if (sizeBytes < 1024 ** 3) return `${(sizeBytes / (1024 ** 2)).toFixed(2)} MB`;
    if (sizeBytes < 1024 ** 4) return `${(sizeBytes / (1024 ** 3)).toFixed(2)} GB`;
    return `${(sizeBytes / (1024 ** 4)).toFixed(2)} TB`;
}

function getDriveLetter(p) {
    // Windows: C:\Users -> C  |  D:/a/b -> D
    const match = p.match(/^([a-zA-Z]):[\\\/]/);
    if (match) return match[1];
    return "UNKNOWN";
}


// ──────────────────────── 扫描结果容器 ────────────────────────

const result = {
    totalDirs: 0,
    totalFiles: 0,
    skipped: 0,
    dirStats: new Map(),   // path -> {size, dirs, files}
    fileSizes: new Map(),  // path -> size
    treeOrder: [],         // [{path, depth, isDir}]
    done: false,
    currentItem: "",
};


// ──────────────────────── 扫描统计 ────────────────────────

/**
 * 迭代遍历目录树，统计文件/文件夹信息和大小。
 * 每 200 项 yield 一次让进度条刷新。
 */
async function scanDirectory(rootPath) {
    const stack = [{ path: rootPath, depth: 0, isDir: true }];
    let yieldCounter = 0;

    while (stack.length > 0) {
        const { path: currentPath, depth, isDir } = stack.pop();
        result.treeOrder.push({ path: currentPath, depth, isDir });
        result.currentItem = path.basename(currentPath) || currentPath;

        if (isDir) {
            if (!result.dirStats.has(currentPath)) {
                result.dirStats.set(currentPath, { size: 0, dirs: 0, files: 0 });
            }

            let entries;
            try {
                entries = fs.readdirSync(currentPath).sort();
            } catch (e) {
                continue;
            }

            const childDirs = [];
            const childFiles = [];

            for (const entry of entries) {
                // 跳过排除名单中的文件夹/文件
                if (isExcluded(entry)) {
                    result.skipped++;
                    continue;
                }

                const fullPath = path.join(currentPath, entry);
                let stat;
                try {
                    stat = fs.statSync(fullPath);
                } catch (e) {
                    continue;
                }

                if (stat.isDirectory()) {
                    childDirs.push({ path: fullPath, depth: depth + 1, isDir: true });
                    result.totalDirs++;
                    result.dirStats.get(currentPath).dirs++;
                } else {
                    childFiles.push({ path: fullPath, depth: depth + 1, isDir: false });
                    result.totalFiles++;
                    result.dirStats.get(currentPath).files++;
                    result.fileSizes.set(fullPath, stat.size);
                }
            }

            // 文件夹排前面，文件排后面；逆序入栈保证正序出栈
            for (let i = childFiles.length - 1; i >= 0; i--) stack.push(childFiles[i]);
            for (let i = childDirs.length - 1; i >= 0; i--) stack.push(childDirs[i]);
        }

        // 每 200 项 yield 一次，让进度条有机会刷新
        yieldCounter++;
        if (yieldCounter >= 200) {
            yieldCounter = 0;
            await new Promise((resolve) => setImmediate(resolve));
        }
    }

    // ── 累加文件夹总大小 ──
    // 步骤1: 先把各文件夹直接子文件的大小加到该文件夹
    for (const { path: p, depth, isDir } of result.treeOrder) {
        if (!isDir && depth > 0) {
            const parent = path.dirname(p);
            if (result.dirStats.has(parent)) {
                result.dirStats.get(parent).size += result.fileSizes.get(p) || 0;
            }
        }
    }

    // 步骤2: 再自底向上累加子文件夹大小到父文件夹
    const depthMap = new Map(); // depth -> [dir_paths]
    for (const { path: p, depth, isDir } of result.treeOrder) {
        if (isDir && depth > 0) {
            if (!depthMap.has(depth)) depthMap.set(depth, []);
            depthMap.get(depth).push(p);
        }
    }

    const sortedDepths = [...depthMap.keys()].sort((a, b) => b - a);
    for (const depth of sortedDepths) {
        for (const dirPath of depthMap.get(depth)) {
            const parent = path.dirname(dirPath);
            if (result.dirStats.has(parent)) {
                result.dirStats.get(parent).size += result.dirStats.get(dirPath).size;
            }
        }
    }

    result.done = true;
}


// ──────────────────────── 进度条 ────────────────────────

function startProgress(message) {
    const spinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
    let idx = 0;
    const timer = setInterval(() => {
        if (result.done) {
            clearInterval(timer);
            process.stdout.write("\r" + " ".repeat(100) + "\r");
            return;
        }
        let item = result.currentItem;
        if (item.length > 40) item = "..." + item.slice(-37);
        const line = `\r${message} ${spinner[idx % spinner.length]}  文件夹: ${result.totalDirs}  文件: ${result.totalFiles}  跳过: ${result.skipped}  | ${item}`;
        process.stdout.write(line);
        idx++;
    }, 100);
    return timer;
}


// ──────────────────────── 构建树文本 ────────────────────────

function buildTreeText(rootPath, elapsed) {
    const lines = [];

    // ── 头部总结 ──
    lines.push("=".repeat(60));
    lines.push(`扫描目录: ${rootPath}`);
    lines.push(`文件夹数量: ${result.totalDirs} 个`);
    lines.push(`文件数量: ${result.totalFiles} 个`);
    lines.push(`跳过(排除名单): ${result.skipped} 项`);
    lines.push(`耗时: ${elapsed.toFixed(1)} 秒`);
    lines.push("=".repeat(60));
    lines.push("");

    // ── 目录树 ──
    const totalCount = result.treeOrder.length;
    for (let i = 0; i < totalCount; i++) {
        const { path: p, depth, isDir } = result.treeOrder[i];
        const indent = "    ".repeat(depth);
        const name = depth > 0 ? path.basename(p) : p;

        if (isDir) {
            const info = result.dirStats.get(p) || { size: 0, dirs: 0, files: 0 };
            const totalItems = info.dirs + info.files;
            if (depth === 0) {
                lines.push(`${name}  (${totalItems}项, ${formatSize(info.size)})`);
            } else {
                lines.push(`${indent}${name}  (${totalItems}项, ${formatSize(info.size)})`);
            }
        } else {
            const size = result.fileSizes.get(p) || 0;
            lines.push(`${indent}${name}  (${formatSize(size)})`);
        }

        // 每 1000 项更新一次进度
        if (i % 1000 === 0 && i > 0) {
            const pct = ((i / totalCount) * 100).toFixed(0);
            process.stdout.write(`\r构建中... ${pct}% (${i}/${totalCount})`);
        }
    }

    process.stdout.write("\r" + " ".repeat(60) + "\r");
    return lines.join("\n") + "\n";
}


// ──────────────────────── 主流程 ────────────────────────

async function main() {
    // 获取目标路径
    let target;
    if (process.argv[2]) {
        target = process.argv[2];
    } else {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        target = await new Promise((resolve) => {
            rl.question("请输入文件夹路径: ", (answer) => {
                rl.close();
                resolve(answer.trim().replace(/["']/g, ""));
            });
        });
    }

    // 验证路径
    try {
        if (!fs.statSync(target).isDirectory()) {
            console.log(`错误: 路径不存在或不是文件夹 -> ${target}`);
            return;
        }
    } catch (e) {
        console.log(`错误: 路径不存在或不是文件夹 -> ${target}`);
        return;
    }

    target = path.resolve(target);
    console.log(`开始扫描: ${target}`);

    // ── 阶段 1: 异步扫描 + 进度条 ──
    const t0 = Date.now();
    result.done = false;

    const timer = startProgress("扫描中");
    await scanDirectory(target);
    clearInterval(timer);
    process.stdout.write("\r" + " ".repeat(100) + "\r");

    const elapsed = (Date.now() - t0) / 1000;
    console.log(`扫描完成！文件夹: ${result.totalDirs}  文件: ${result.totalFiles}  跳过: ${result.skipped}  耗时: ${elapsed.toFixed(1)}秒`);

    // ── 阶段 2: 构建文本 ──
    const t2 = Date.now();
    const textContent = buildTreeText(target, elapsed);
    console.log(`构建完成！耗时: ${((Date.now() - t2) / 1000).toFixed(1)}秒`);

    // ── 写入文件 ──
    const scriptDir = __dirname;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const nowStr =
        `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
        `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const drive = getDriveLetter(target);
    const outputName = `${nowStr}-${drive}.txt`;
    const outputPath = path.join(scriptDir, outputName);

    fs.writeFileSync(outputPath, textContent, "utf-8");

    console.log(`\n已生成: ${outputPath}`);
    console.log(`总耗时: ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
}

main();
