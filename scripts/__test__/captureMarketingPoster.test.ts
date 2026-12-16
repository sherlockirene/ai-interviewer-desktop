// 中文：宣传首屏截图只访问 Storybook 构建目录，不允许越界读取文件。
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createMarketingPreviewServer } from '../captureMarketingPoster';

const roots: string[] = [];

afterEach(async () => {
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true });
});

it('serves Storybook assets from the build root only', async () => {
  const root = await mkdtemp(join(tmpdir(), 'marketing-poster-'));
  roots.push(root);
  await writeFile(join(root, 'iframe.html'), '<html>app</html>');
  const secret = join(root, '..', 'marketing-poster-secret.json');
  await writeFile(secret, '{"private":true}');
  await symlink(secret, join(root, 'outside.json'));
  const server = createMarketingPreviewServer(root);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('missing server address');

  try {
    const origin = `http://127.0.0.1:${address.port}`;
    const asset = await fetch(`${origin}/iframe.html`);
    expect(asset.status).toBe(200);
    expect(await asset.text()).toBe('<html>app</html>');
    expect((await fetch(`${origin}/outside.json`)).status).toBe(403);
  } finally {
    await rm(secret, { force: true });
    await new Promise<void>((resolve, reject) =>
      server.close(error => (error ? reject(error) : resolve()))
    );
  }
});
