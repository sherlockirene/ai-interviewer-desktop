// 下载并校验 Windows Qdrant，校验完成后才发布缓存标记。
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';

const archiveName = 'qdrant-x86_64-pc-windows-msvc';
const url = `https://github.com/qdrant/qdrant/releases/download/v1.13.4/${archiveName}.zip`;
const hash = (buffer: Buffer) =>
  createHash('sha256').update(buffer).digest('hex');

/** 保留已有安装直至下载/解压/PE 校验成功，失败不写版本标记。 */
export const downloadWindowsQdrant = async (input: {
  directory: string;
  download: (url: string, destination: string) => Promise<void>;
  extract: (archive: string, directory: string) => Promise<void>;
}): Promise<void> => {
  const binary = join(input.directory, 'qdrant.exe');
  const marker = join(input.directory, '.windows-version.json');
  try {
    const installed = JSON.parse(await readFile(marker, 'utf8'));
    const data = await readFile(binary);
    if (
      installed.asset === archiveName &&
      installed.version === 'v1.13.4' &&
      installed.sha256 === hash(data) &&
      data.subarray(0, 2).toString() === 'MZ'
    )
      return;
  } catch {
    /* 首次下载或缓存损坏时重新获取。 */
  }
  await mkdir(input.directory, { recursive: true });
  const temporary = await mkdtemp(join(input.directory, '.download-'));
  try {
    const archive = join(temporary, 'qdrant.zip');
    await input.download(url, archive);
    await input.extract(archive, temporary);
    const extracted = join(temporary, 'qdrant.exe');
    const data = await readFile(extracted);
    if (data.subarray(0, 2).toString() !== 'MZ')
      throw new Error('qdrant_invalid_executable');
    await rm(marker, { force: true });
    await rm(binary, { force: true });
    await rename(extracted, binary);
    await writeFile(
      marker,
      JSON.stringify({
        asset: archiveName,
        version: 'v1.13.4',
        sha256: hash(data),
      })
    );
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
};
