import { readFile } from 'node:fs/promises';
// 中文：将已校验的官网宣传包发布到 OSS；当前指针仅在版本资源完整后更新。
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  type MarketingOssClient,
  createMarketingStageOssStorage,
} from './marketingStageOssStorage';
import { publishMarketingStage } from './marketingStagePublisher';
import { loadReleaseEnvironment } from './release/releaseRuntime';

async function main(): Promise<void> {
  const root = process.cwd();
  loadReleaseEnvironment(root);
  const bucket = process.env.OSS_BUCKET ?? 'interviewer-oss-releases';
  const region = process.env.OSS_REGION ?? 'cn-hangzhou';
  const key = process.env.OSS_ACCESS_KEY_ID;
  const secret = process.env.OSS_ACCESS_KEY_SECRET;
  if (!key || !secret) throw new Error('marketing_oss_credentials_required');
  const bundleRoot = resolve(
    root,
    '../interviewer_back/packages/web/public/product-demo'
  );
  const pointer = JSON.parse(
    await readFile(resolve(bundleRoot, 'current.json'), 'utf8')
  ) as { manifest?: unknown };
  if (typeof pointer.manifest !== 'string')
    throw new Error('marketing_current_pointer_invalid');
  const match = pointer.manifest.match(
    /^\/product-demo\/(\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?-[a-f0-9]{12})\/manifest\.json$/
  );
  if (!match) throw new Error('marketing_current_pointer_invalid');
  const bundleDirectory = resolve(bundleRoot, match[1]);
  const OSS = createRequire(import.meta.url)('ali-oss') as new (
    options: object
  ) => MarketingOssClient;
  const client = new OSS({
    accessKeyId: key,
    accessKeySecret: secret,
    bucket,
    region: `oss-${region}`,
    timeout: 300_000,
  });
  const storage = createMarketingStageOssStorage(client);
  const result = await publishMarketingStage(bundleDirectory, storage);
  process.stdout.write(
    `官网宣传包已发布：${result.directory}，${result.assetCount} 个静态资源；current.json 已切换。\n`
  );
}

void main().catch(error => {
  const raw = error instanceof Error ? error.message : '';
  const known = raw.match(
    /^(marketing_(?:oss_[a-z_]+|current_pointer_invalid)|marketing_remote_object_(?:conflict|verify_failed)): ([A-Za-z0-9._/-]+)$/
  );
  const message = known
    ? `${known[1]}: ${known[2]}`
    : /^marketing_[a-z_]+$/.test(raw)
      ? raw
      : 'marketing_publish_failed_check_command_output';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
