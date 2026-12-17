/**
 * upload-to-oss.mjs
 *
 * 由统一的 tag CI 发布流程更新 OSS feed 和下载元数据。
 * 安装包必须已经由统一上传器校验并上传；禁止本地直接发布。
 *
 * 前置条件：
 *   - .env.release 中配置 OSS_ACCESS_KEY_ID / OSS_ACCESS_KEY_SECRET
 *   - devDependencies 中已安装 ali-oss
 *
 * 该脚本由 scripts/release/uploadRelease.ts 在 tag CI 中调用。
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import OSS from 'ali-oss';

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8'));
const version = pkg.version;
const tag = `v${version}`;
const isTagPush =
  process.env.GITHUB_EVENT_NAME === 'push' &&
  process.env.GITHUB_REF === `refs/tags/${tag}`;
const isOssRecovery =
  process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
  process.env.GITHUB_REF === 'refs/heads/main' &&
  process.env.GITHUB_WORKFLOW_REF ===
    'sherlockirene/ai-interviewer-desktop/.github/workflows/retry-oss-release.yml@refs/heads/main' &&
  process.env.RELEASE_RECOVERY_TAG === tag &&
  /^\d+$/.test(process.env.RELEASE_RECOVERY_SOURCE_RUN_ID || '');
const githubTagContextIsValid =
  process.env.GITHUB_ACTIONS === 'true' &&
  (isTagPush || isOssRecovery) &&
  process.env.GITHUB_REPOSITORY === 'sherlockirene/ai-interviewer-desktop';

if (!githubTagContextIsValid) {
  process.stderr.write('oss_upload_tag_ci_required\n');
  process.exit(1);
}
if (process.env.RELEASE_ARTIFACTS_UPLOADED !== '1') {
  process.stderr.write('oss_upload_pipeline_required\n');
  process.exit(1);
}

// ── 加载 .env.release ──
try {
  const envContent = readFileSync(resolve('.env.release'), 'utf-8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (process.env[key] === undefined) process.env[key] = val;
  }
} catch {
  // .env.release 不存在，依赖已有环境变量
}

const {
  OSS_ACCESS_KEY_ID,
  OSS_ACCESS_KEY_SECRET,
  OSS_BUCKET = 'interviewer-oss-releases',
  OSS_REGION = 'cn-hangzhou',
} = process.env;

if (!OSS_ACCESS_KEY_ID || !OSS_ACCESS_KEY_SECRET) {
  process.stderr.write('❌ 缺少 OSS_ACCESS_KEY_ID 或 OSS_ACCESS_KEY_SECRET\n');
  process.exit(1);
}

// ── 初始化 OSS 客户端 ──
const client = new OSS({
  accessKeyId: OSS_ACCESS_KEY_ID,
  accessKeySecret: OSS_ACCESS_KEY_SECRET,
  region: `oss-${OSS_REGION}`,
  bucket: OSS_BUCKET,
  secure: true,
  timeout: 300_000, // 5 minutes — large DMG/ZIP uploads need extended timeout
});

const arch = process.env.RELEASE_ARCH || process.arch;
if (arch !== 'arm64' && arch !== 'x64') {
  process.stderr.write(`❌ 不支持的 macOS 发布架构: ${arch}\n`);
  process.exit(1);
}
const distDir = resolve(process.env.RELEASE_DIST_DIR || `dist/v${version}`);
const OSS_BASE = `https://${OSS_BUCKET}.oss-${OSS_REGION}.aliyuncs.com`;

function readReleaseNotes() {
  try {
    const entries = JSON.parse(
      readFileSync(resolve('release-notes.json'), 'utf-8')
    );
    if (Array.isArray(entries)) return entries;
  } catch {
    // Missing notes should not block artifact upload; metadata gets a clear fallback entry.
  }
  return [];
}

const releaseNotes = readReleaseNotes();
const currentRelease = releaseNotes.find(
  entry => entry.version === version
) ?? {
  version,
  date: new Date().toISOString().slice(0, 10),
  changes: ['版本已发布，更新日志待补充。'],
};

process.stdout.write(`📦 上传 v${version} 到 OSS\n`);
process.stdout.write(`   桶: oss://${OSS_BUCKET}\n\n`);

// ── 检查产物目录 ──
try {
  statSync(distDir);
} catch {
  process.stderr.write(`❌ 产物目录不存在: dist/v${version}\n`);
  process.exit(1);
}

const files = readdirSync(distDir);
const artifactPrefix = `ai-interviewer-v${version}-mac-${arch}`;
const dmgFile = files.find(f => f === `${artifactPrefix}.dmg`);
const zipFile = files.find(f => f === `${artifactPrefix}.zip`);

if (!dmgFile || !zipFile) {
  process.stderr.write('❌ 缺少 dmg 或 zip 文件\n');
  process.exit(1);
}

process.stdout.write(`   DMG: ${dmgFile}\n`);
process.stdout.write(`   ZIP: ${zipFile}\n\n`);

// ── 上传工具函数 ──
async function putContent(remoteName, content) {
  await client.put(remoteName, Buffer.from(content));
}

// ── 上传版本文件 ──
process.stdout.write('── 上传版本文件 ──\n');
// 不可变安装包由 scripts/release/uploadRelease.ts 先完成校验并上传。
process.stdout.write('\n');

// ── 上传 latest feed（自动更新用）──
process.stdout.write('── 上传 latest feed ──\n');

// releases/latest/ only contains latest-mac.yml pointing to the ZIP with relative path.
// electron-updater reads this YAML to discover updates; the ZIP URL resolves relative to the feed URL.
const zipStat = statSync(join(distDir, zipFile));
const { createHash } = await import('node:crypto');
const zipContent = readFileSync(join(distDir, zipFile));
const zipSha512 = createHash('sha512').update(zipContent).digest('base64');
const latestFeedName =
  arch === 'arm64'
    ? 'releases/latest/latest-mac.yml'
    : 'releases/latest/x64/latest-mac.yml';
const versionRelativePath =
  arch === 'arm64'
    ? `../v${version}/${zipFile}`
    : `../../v${version}/${zipFile}`;
const latestYml = `version: ${version}
files:
  - url: ${versionRelativePath}
    sha512: ${zipSha512}
    size: ${zipStat.size}
path: ${versionRelativePath}
sha512: ${zipSha512}
releaseDate: '${new Date().toISOString()}'
`;
await putContent(latestFeedName, latestYml);
process.stdout.write('\n');

// ── 生成 metadata.json ──
process.stdout.write('── 生成 metadata.json ──\n');
const dmgStat = statSync(join(distDir, dmgFile));
const metadata = {
  version,
  arch,
  date: currentRelease.date,
  mac: {
    fileSize: `${Math.round(dmgStat.size / 1024 / 1024)} MB`,
    url: `${OSS_BASE}/releases/v${version}/${dmgFile}`,
  },
  changelog: currentRelease.changes,
  releases: releaseNotes.length > 0 ? releaseNotes : [currentRelease],
};

const metadataName = `releases/metadata-${arch}.json`;
const metadataContent = JSON.stringify(metadata, null, 2);
await putContent(metadataName, metadataContent);
if (arch === 'arm64') {
  await putContent('releases/metadata.json', metadataContent);
}
process.stdout.write('\n');

// ── 验证 ──
process.stdout.write('── 验证 ──\n');
try {
  const res = await fetch(`${OSS_BASE}/${metadataName}`);
  if (res.ok) {
    const data = await res.json();
    process.stdout.write(`✅ metadata.json 可访问，版本: v${data.version}\n`);
  } else {
    process.stdout.write(`⚠️  metadata.json 返回 HTTP ${res.status}\n`);
  }
} catch (e) {
  process.stdout.write(`⚠️  验证失败: ${e.message}\n`);
}

// ── 清理旧版本 ──
const KEEP_VERSIONS = Number.parseInt(process.env.OSS_KEEP_VERSIONS || '3', 10);

process.stdout.write('── 清理旧版本 ──\n');
try {
  const { prefixes } = await client.list({ prefix: 'releases/v' });
  const candidateVersions = (prefixes ?? [])
    .map(p => p.prefix.replace('releases/', '').replace('/', ''))
    .filter(v => /^v\d+\.\d+\.\d+$/.test(v));
  const architectureObjectsByVersion = new Map();
  const remoteVersions = [];
  for (const remoteVersion of candidateVersions) {
    const versionPrefix = `releases/${remoteVersion}/`;
    const { objects } = await client.list({ prefix: versionPrefix });
    const architectureFiles = (objects ?? [])
      .map(object => object.name)
      .filter(name => name.includes(`-mac-${arch}.`));
    if (architectureFiles.length > 0 || remoteVersion === `v${version}`) {
      remoteVersions.push(remoteVersion);
      architectureObjectsByVersion.set(remoteVersion, architectureFiles);
    }
  }
  remoteVersions.sort((a, b) => {
    const pa = a.slice(1).split('.').map(Number);
    const pb = b.slice(1).split('.').map(Number);
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
  });

  const toDelete = remoteVersions.slice(
    0,
    Math.max(0, remoteVersions.length - KEEP_VERSIONS)
  );

  for (const v of toDelete) {
    const architectureFiles = architectureObjectsByVersion.get(v) ?? [];
    for (const name of architectureFiles) {
      await client.delete(name);
      process.stdout.write(`   🗑  删除 ${name}\n`);
    }
  }

  if (toDelete.length === 0) {
    process.stdout.write('   无需清理\n');
  }
} catch (e) {
  process.stdout.write(`⚠️  清理失败: ${e.message}\n`);
}

process.stdout.write('\n');
process.stdout.write('✅ 上传完成\n');
process.stdout.write(`   下载页: ${OSS_BASE}/releases/v${version}/\n`);
process.stdout.write(`   更新源: ${OSS_BASE}/releases/latest/\n`);
