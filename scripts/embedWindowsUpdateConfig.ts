// Windows --dir 与 NSIS 共用更新配置，不使用 Mac 的 .app/Contents/Resources 路径。
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';

/** 保留发布者签名校验信息；未签名 RC 不伪造 publisherName。 */
export const embedWindowsUpdateConfig = async (
  appOutDir: string,
  metadata: {
    updateBaseUrl: string;
    publisherName?: string;
    provider?: 'github' | 'generic';
  }
): Promise<void> => {
  const resources = join(appOutDir, 'resources');
  await mkdir(resources, { recursive: true });
  const provider = metadata.provider ?? 'github';
  await writeFile(
    join(resources, 'app-update.yml'),
    stringify({
      provider,
      ...(provider === 'github'
        ? {
            owner: 'sherlockirene',
            repo: 'ai-interviewer-desktop',
            releaseType: 'release',
          }
        : { url: metadata.updateBaseUrl }),
      channel: 'latest',
      updaterCacheDirName: 'ai-interviewer-windows-x64-updater',
      ...(metadata.publisherName
        ? { publisherName: [metadata.publisherName] }
        : {}),
    }),
    'utf8'
  );
};
