// 中文：校验并发布官网宣传包，先上传不可变资源，最后切换当前版本指针。
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { verifyMarketingStage } from './packageMarketingStage';

/** 中文：OSS 已有对象的摘要；缺少摘要时不能安全复用该对象。 */
export interface MarketingRemoteObject {
  sha256?: string;
}

/** 中文：OSS 上传对象的缓存、类型和摘要元数据。 */
export interface MarketingUploadOptions {
  sha256: string;
  contentType: string;
  cacheControl: string;
  contentSecurityPolicy?: string;
}

/** 中文：发布流程依赖的最小存储接口，测试可替换成内存实现。 */
export interface MarketingStageStorage {
  head: (key: string) => Promise<MarketingRemoteObject | null>;
  putFile: (
    key: string,
    path: string,
    options: MarketingUploadOptions
  ) => Promise<void>;
  putText: (
    key: string,
    value: string,
    options: MarketingUploadOptions
  ) => Promise<void>;
}

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';
const NO_STORE = 'no-store';
const SAME_ORIGIN_CSP =
  "frame-ancestors 'self'; base-uri 'self'; object-src 'none'";
const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const sha256 = async (path: string): Promise<string> =>
  createHash('sha256')
    .update(await readFile(path))
    .digest('hex');

/** 中文：复用相同摘要的不可变对象，冲突或未知旧对象一律停止发布。 */
async function putImmutableFile(
  storage: MarketingStageStorage,
  key: string,
  path: string,
  digest: string,
  contentType: string,
  contentSecurityPolicy?: string
): Promise<void> {
  const existing = await storage.head(key);
  if (existing) {
    if (existing.sha256 !== digest)
      throw new Error(`marketing_remote_object_conflict: ${key}`);
    return;
  }
  await storage.putFile(key, path, {
    sha256: digest,
    contentType,
    cacheControl: IMMUTABLE_CACHE,
    ...(contentSecurityPolicy ? { contentSecurityPolicy } : {}),
  });
  const uploaded = await storage.head(key);
  if (uploaded?.sha256 !== digest)
    throw new Error(`marketing_remote_object_verify_failed: ${key}`);
}

/** 中文：核对本地完整宣传包后发布版本目录，并将 current.json 作为最后写入项。 */
export async function publishMarketingStage(
  bundleDirectory: string,
  storage: MarketingStageStorage
): Promise<{ directory: string; assetCount: number }> {
  const manifest = await verifyMarketingStage(bundleDirectory);
  const versionPrefix = `product-demo/${manifest.directory}`;
  for (const asset of manifest.assets) {
    const path = join(bundleDirectory, asset.path);
    await putImmutableFile(
      storage,
      `${versionPrefix}/${asset.path}`,
      path,
      asset.sha256,
      MIME_TYPES[extname(asset.path).toLowerCase()] ??
        'application/octet-stream',
      asset.path === 'iframe.html' ? SAME_ORIGIN_CSP : undefined
    );
  }
  const manifestPath = join(bundleDirectory, 'manifest.json');
  const manifestDigest = await sha256(manifestPath);
  await putImmutableFile(
    storage,
    `${versionPrefix}/manifest.json`,
    manifestPath,
    manifestDigest,
    MIME_TYPES['.json']
  );

  const pointer = `${JSON.stringify({
    protocolVersion: 1,
    manifest: `/product-demo/${manifest.directory}/manifest.json`,
  })}\n`;
  const pointerDigest = createHash('sha256').update(pointer).digest('hex');
  await storage.putText('product-demo/current.json', pointer, {
    sha256: pointerDigest,
    contentType: MIME_TYPES['.json'],
    cacheControl: NO_STORE,
  });
  return { directory: manifest.directory, assetCount: manifest.assets.length };
}
