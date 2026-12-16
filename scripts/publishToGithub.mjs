/**
 * publishToGithub.mjs
 *
 * 将 dist/v${version}/ 中的构建产物发布到 GitHub Releases
 * 使用 gh CLI，不依赖 electron-builder 的 publish 机制
 *
 * 前置条件：
 *   - gh CLI 已安装且已认证（gh auth login）
 *   - 产物已在 dist/v${version}/ 中（先运行 pnpm release:mac:adhoc）
 *
 * 用法：
 *   pnpm release:mac:adhoc:publish:builder
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";

const MAX_RETRIES = 3;

// ── 读取版本号 ──
const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf-8"));
const version = pkg.version;
const distDir = resolve(`dist/v${version}`);
const tag = `v${version}`;

process.stdout.write(`📦 发布 ${tag} 到 GitHub Releases\n\n`);

// ── 检查产物目录 ──
try {
  statSync(distDir);
} catch {
  process.stderr.write(`❌ 产物目录不存在: dist/v${version}\n`);
  process.exit(1);
}

// ── 收集要上传的文件（dmg + zip，不含 blockmap）──
const files = readdirSync(distDir).filter(
  (f) =>
    (f.endsWith(".dmg") || f.endsWith(".zip")) && !f.includes("blockmap")
);

if (files.length === 0) {
  process.stderr.write("❌ 没有找到 dmg 或 zip 文件\n");
  process.exit(1);
}

process.stdout.write("   上传文件:\n");
for (const f of files) {
  const size = statSync(join(distDir, f)).size;
  process.stdout.write(`   - ${f} (${Math.round(size / 1024 / 1024)} MB)\n`);
}
process.stdout.write("\n");

// ── gh CLI 封装 ──
function gh(args) {
  return execFileSync("gh", args.split(" "), {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 300_000, // 5 分钟超时
  });
}

// ── 上传单个文件（带重试）──
function uploadFile(filePath) {
  const name = filePath.split("/").pop();
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      process.stdout.write(`   上传 ${name}（第 ${attempt} 次）...`);
      gh(`release upload ${tag} ${filePath} --clobber`);
      process.stdout.write(" ✅\n");
      return;
    } catch (e) {
      process.stdout.write(" ❌\n");
      if (attempt === MAX_RETRIES) {
        throw e;
      }
      process.stdout.write("   重试中...\n");
    }
  }
}

// ── 检查 release 是否已存在 ──
let releaseExists = false;
try {
  gh(`release view ${tag}`);
  releaseExists = true;
} catch {
  // release 不存在，正常
}

// ── 创建 release（不含文件）──
if (!releaseExists) {
  process.stdout.write(`   创建 Release ${tag}...\n`);
  gh(`release create ${tag} --title ${tag} --generate-notes`);
  process.stdout.write("   ✅ Release 已创建\n\n");
} else {
  process.stdout.write(`   Release ${tag} 已存在\n\n`);
}

// ── 逐个上传文件 ──
process.stdout.write("── 上传资产 ──\n");
for (const f of files) {
  uploadFile(join(distDir, f));
}

process.stdout.write("\n");
process.stdout.write("✅ 发布完成\n");
process.stdout.write(
  `   https://github.com/sherlockirene/ai-interviewer-desktop/releases/tag/${tag}\n`
);
