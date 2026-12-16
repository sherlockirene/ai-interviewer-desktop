// 平台下载入口；非 Windows 保留既有下载器及缓存行为。
import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { downloadWindowsQdrant } from './downloadWindowsQdrant';

const exec = promisify(execFile);
const main = async () => {
  if (process.platform !== 'win32') {
    await exec(process.execPath, [resolve('scripts/download-qdrant.js')]);
    return;
  }
  if (process.arch !== 'x64') throw new Error('windows_qdrant_requires_x64');
  await downloadWindowsQdrant({
    directory: resolve('resources/qdrant'),
    download: async (url, destination) => {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(180_000),
      });
      if (!response.ok || !response.body)
        throw new Error('qdrant_download_failed');
      await pipeline(
        Readable.fromWeb(
          response.body as import('node:stream/web').ReadableStream
        ),
        createWriteStream(destination)
      );
    },
    extract: async (archive, directory) => {
      // 路径通过环境变量传入 PowerShell，避免将路径当成脚本代码。
      await exec(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Expand-Archive -LiteralPath $env:QDRANT_ARCHIVE -DestinationPath $env:QDRANT_DESTINATION -Force',
        ],
        {
          env: {
            ...process.env,
            QDRANT_ARCHIVE: archive,
            QDRANT_DESTINATION: directory,
          },
        }
      );
    },
  });
};
void main().catch(() => {
  process.stderr.write('Qdrant asset download failed\n');
  process.exitCode = 1;
});
