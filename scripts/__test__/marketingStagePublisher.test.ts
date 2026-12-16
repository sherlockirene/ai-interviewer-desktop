// 中文：验证宣传资源按不可变版本上传，并在完整校验后切换当前指针。
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { publishMarketingStage } from '../marketingStagePublisher';

const roots: string[] = [];

afterEach(async () => {
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true });
});

it('publishes verified immutable files before switching current.json', async () => {
  const root = await mkdtemp(join(tmpdir(), 'marketing-publish-'));
  roots.push(root);
  const directory = '0.2.9-aaaaaaaaaaaa';
  const bundle = join(root, directory);
  await mkdir(join(bundle, 'assets'), { recursive: true });
  const assets = [];
  for (const [path, value] of [
    ['iframe.html', '<html></html>'],
    ['assets/app.js', 'console.log(1)'],
    ['poster.png', 'png'],
  ]) {
    await writeFile(join(bundle, path), value);
    assets.push({
      path,
      bytes: Buffer.byteLength(value),
      sha256: createHash('sha256').update(value).digest('hex'),
    });
  }
  await writeFile(
    join(bundle, 'manifest.json'),
    JSON.stringify({
      protocolVersion: 1,
      desktopVersion: '0.2.9',
      sourceCommit: 'a'.repeat(40),
      fixtureVersion: 8,
      directory,
      entry: 'iframe.html?id=marketing-product-stage--website&viewMode=story',
      poster: 'poster.png',
      assets,
    })
  );
  const events: string[] = [];
  const objects = new Map<string, string>();
  const storage = {
    head: vi.fn(async (key: string): Promise<{ sha256?: string } | null> => {
      events.push(`head:${key}`);
      const sha256 = objects.get(key);
      return sha256 ? { sha256 } : null;
    }),
    putFile: vi.fn(async (key: string, _path: string, options: { sha256: string }) => {
      events.push(`file:${key}`);
      objects.set(key, options.sha256);
    }),
    putText: vi.fn(async (key: string, _value: string, options: { sha256: string }) => {
      events.push(`text:${key}`);
      objects.set(key, options.sha256);
    }),
  };

  await publishMarketingStage(bundle, storage);

  const pointerEvent = events.findIndex(event => event === 'text:product-demo/current.json');
  expect(pointerEvent).toBe(events.length - 1);
  expect(storage.putFile).toHaveBeenCalledWith(
    `product-demo/${directory}/iframe.html`,
    join(bundle, 'iframe.html'),
    expect.objectContaining({
      sha256: assets[0].sha256,
      cacheControl: 'public, max-age=31536000, immutable',
    })
  );
  expect(storage.putFile).toHaveBeenCalledWith(
    `product-demo/${directory}/manifest.json`,
    join(bundle, 'manifest.json'),
    expect.objectContaining({
      cacheControl: 'public, max-age=31536000, immutable',
    })
  );
  expect(storage.putText).toHaveBeenCalledWith(
    'product-demo/current.json',
    expect.stringContaining(`/product-demo/${directory}/manifest.json`),
    expect.objectContaining({ cacheControl: 'no-store' })
  );
});

it('does not publish a bundle whose local asset digest is invalid', async () => {
  const root = await mkdtemp(join(tmpdir(), 'marketing-publish-invalid-'));
  roots.push(root);
  const bundle = join(root, '0.2.9-aaaaaaaaaaaa');
  await mkdir(bundle);
  await writeFile(join(bundle, 'iframe.html'), '<html></html>');
  await writeFile(join(bundle, 'poster.png'), 'png');
  await writeFile(
    join(bundle, 'manifest.json'),
    JSON.stringify({
      protocolVersion: 1,
      desktopVersion: '0.2.9',
      sourceCommit: 'a'.repeat(40),
      fixtureVersion: 8,
      directory: '0.2.9-aaaaaaaaaaaa',
      entry: 'iframe.html?id=marketing-product-stage--website&viewMode=story',
      poster: 'poster.png',
      assets: [
        { path: 'iframe.html', bytes: 0, sha256: '0'.repeat(64) },
        {
          path: 'poster.png',
          bytes: 3,
          sha256: createHash('sha256').update('png').digest('hex'),
        },
      ],
    })
  );
  const storage = {
    head: vi.fn(),
    putFile: vi.fn(),
    putText: vi.fn(),
  };

  await expect(publishMarketingStage(bundle, storage)).rejects.toThrow(
    'asset digest mismatch'
  );
  expect(storage.putFile).not.toHaveBeenCalled();
  expect(storage.putText).not.toHaveBeenCalled();
});
