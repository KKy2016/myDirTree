/**
这是一个用于遍历并统计指定文件夹下所有文件和子文件夹的 Node.js 脚本。

它的主要功能如下：
1.输入文件夹路径：程序启动后，要求用户输入一个文件夹路径。
2.递归遍历目录：递归遍历该路径下的所有文件和子文件夹。
3.统计大小：对每个文件和文件夹，统计其大小（文件夹为其所有内容的总和），并以 MB 或 GB 为单位显示。
4.生成树形结构文本：以缩进的树形结构格式生成所有内容的文本，便于在如 Sublime Text 这样的编辑器中折叠查看。
5.输出到 txt 文件：将结果保存为一个以当前时间和盘符命名的 txt 文件，文件保存在脚本所在目录。

简单来说，这个程序可以帮助你快速查看某个目录下所有文件和文件夹的结构及其大小，并将结果保存为可折叠的文本文件。
 * 
*/

console.log("-=-=-=-=-=-=-=文件夹结构获取工具-=-=-=-=-=-=-=-=-=-=");
const fs = require('fs');
const path = require('path');
const readline = require('readline');
var stopN=21;//当文件路径长度大于21时停止访问,最大目录深度（以"/"分割的数量）


/**
 * 格式化文件大小
 * <1KB 显示为 byte
 * <1MB 显示为 KB
 * <1GB 显示为 MB
 * <1TB 显示为 GB
 */
function formatSize(bytes) {
    if (bytes < 1024) {
        return bytes + ' byte';
    } else if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(2) + ' KB';
    } else if (bytes < 1024 * 1024 * 1024) {
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    } else if (bytes < 1024 * 1024 * 1024 * 1024) {
        return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    } else {
        return (bytes / (1024 * 1024 * 1024 * 1024)).toFixed(2) + ' TB';
    }
}

// 判断路径深度
function pathDepth(filePath) {
    // console.log("11filePath:",filePath);
    // console.log("22path.sep:",path.sep);
    // console.log("33filePath.split(path.sep):",filePath.split(path.sep));
    return filePath.split(path.sep).length;
}

/**
 * 获取文件或文件夹的大小（字节）
 * 文件夹大小为其所有内容的总和
 * 增加curLevel参数，保证只统计可见内容
 */
function getSize(filePath, curLevel = 0) {
    try {
        const stats = fs.statSync(filePath);
        if (stats.isFile()) {
            return stats.size;
        } else if (stats.isDirectory()) {
            // 超过最大深度则不再递归统计
            if (curLevel > stopN) return 0;
            return fs.readdirSync(filePath)
                .map(item => getSize(path.join(filePath, item), curLevel + 1))
                .reduce((a, b) => a + b, 0);
        }
        return 0;
    } catch {
        return 0;
    }
}

/**
 * 递归生成树形结构文本，使用缩进便于Sublime Text折叠
 */
function buildTreeText(dirPath, level = 0) {
    let lines = [];
    let items;

    // 超过最大深度则不再递归
    if (pathDepth(dirPath) > stopN) {
        lines.push('    '.repeat(level) + '[目录过深，已省略]');
        return lines;
    }

    try {
        items = fs.readdirSync(dirPath);
    } catch {
        return lines;
    }
    for (const item of items) {
        const fullPath = path.join(dirPath, item);
        let stats;
        try {
            stats = fs.statSync(fullPath);
        } catch {
            continue;
        }
        // 这里传递level+1，保证统计和显示一致
        const size = ` (${formatSize(getSize(fullPath, level + 1))})`;
        const indent = '    '.repeat(level);// 4个空格缩进
        lines.push(indent + item + size);
        if (stats.isDirectory()) {
            lines = lines.concat(buildTreeText(fullPath, level + 1));
        }
    }
    return lines;
}

/**
 * 获取当前时间的格式化字符串：yyyyMMddHHmmssSSS
 */
function getTimeString() {
    const now = new Date();
    const pad = (n, len = 2) => n.toString().padStart(len, '0');
    return now.getFullYear().toString() +
        pad(now.getMonth() + 1) +
        pad(now.getDate()) +
        pad(now.getHours()) +
        pad(now.getMinutes()) +
        pad(now.getSeconds()) +
        pad(now.getMilliseconds(), 3);
}

// 主程序入口
function main() {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    rl.question('请输入文件夹路径: ', (inputPath) => {
        inputPath = inputPath.trim();// 去除首尾空格
        if (!fs.existsSync(inputPath)) {
            console.log('路径不存在');
            rl.close();
            return;
        }
        // 这里根目录level为1
        const rootLine = inputPath + ` (${formatSize(getSize(inputPath, 1))})`;
        const treeLines = buildTreeText(inputPath, 1); // 一级缩进
        const output = [rootLine, ...treeLines].join('\n');

        var r1=inputPath.substring(0,1).toUpperCase();//文件路径的盘符,转为大写
        const fileName = `${getTimeString()}_${r1}_.txt`;
        const outPath = path.join(__dirname, fileName);
        fs.writeFileSync(outPath, output, 'utf-8');
        console.log(`树形结构已写入: ${outPath}`);
        rl.close();
    });
}

main();