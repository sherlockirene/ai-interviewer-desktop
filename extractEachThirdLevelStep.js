#!/usr/bin/env node

/**
 * 脚本：将 plan.md 中所有三级 Step（### Step X.Y — Title）拆分成独立 md 文件
 * 用法：
 *   node extractEachThirdLevelStep.js plan.md docs/steps
 * 文件输出：
 *   docs/steps/Step X.Y.Title.md
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

const [, , planPath, outDir] = process.argv;
if (!planPath || !outDir) {
  console.error(
    'Usage: node extractEachThirdLevelStep.js <plan.md> <output-directory>'
  );
  process.exit(1);
}

const raw = fs.readFileSync(planPath, 'utf8');

// 匹配三级标题 Step，如：### Step 9.5 — 日志与可观测闭环
const stepRegex = /^###\s*Step\s+(\d+(\.\d+)+)\s*—\s*(.+)$/gm;
const matches = [];
let m;
for (m = stepRegex.exec(raw); m !== null; m = stepRegex.exec(raw)) {
  matches.push({
    id: m[1], // e.g. "9.5"
    title: m[3], // e.g. "日志与可观测闭环"
    index: m.index,
  });
}

if (matches.length === 0) {
  console.error('No third-level Step (### Step) found.');
  process.exit(1);
}

// 确保输出目录存在
fs.mkdirSync(outDir, { recursive: true });

// 遍历每一个匹配的 Step
for (let i = 0; i < matches.length; i++) {
  const { id, title, index } = matches[i];

  // 当前 Step 内容起始位置
  const startIndex = index;

  // 下一个 Step 或文件末尾
  const endIndex = i + 1 < matches.length ? matches[i + 1].index : raw.length;

  // 切取内容
  const content = raw.slice(startIndex, endIndex).trim();

  // 生成文件名（把空格和不合法字符替换掉）
  const normalizedTitle = title
    .trim()
    .replace(/[\/\\?%*:|"<>]/g, '') // 去掉不合法文件名字符
    .replace(/\s+/g, '.'); // 空格统一替换为点

  const filename = `Step ${id}.${normalizedTitle}.md`;
  const filePath = path.join(outDir, filename);

  fs.writeFileSync(filePath, `${content}\n`, 'utf8');
  console.log(`Created: ${filePath}`);
}

console.log('Done extracting all third-level steps.');
