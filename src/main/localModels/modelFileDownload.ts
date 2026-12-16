/** 中文：仅下载受信模型数据；按文件恢复断点，校验成功才将.part提升为完整文件。 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { LocalModelFile } from 'shared/localModels/types';
/** 中文：流式摘要避免数百MB模型整体进入主进程内存。 */
export const hashModelFile = async (path: string): Promise<string> => {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest('hex');
};
/** 中文：文件不存在视为0字节，仅用于资源服务自有目录。 */
export const modelFileSize = async (path: string): Promise<number> => {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
};
/** 中文：下载边界由主进程注入，不接受Renderer传递URL或磁盘路径。 */
export const downloadModelFile = async (input: {
  /** 中文：随包固定大小及摘要。 */
  file: LocalModelFile;
  /** 中文：服务拥有的暂存目标文件。 */
  destination: string;
  /** 中文：不可变OSS对象地址。 */
  url: string;
  /** 中文：暂停/取消/退出时终止网络读取。 */
  signal: AbortSignal;
  /** 中文：仅用于确定性HTTP测试，生产使用fetch。 */
  fetcher: typeof fetch;
  /** 中文：当前单文件下载字节数。 */
  progress: (bytes: number) => void;
}): Promise<void> => {
  const { file, destination, signal } = input;
  if (
    (await modelFileSize(destination)) === file.sizeBytes &&
    (await hashModelFile(destination)) === file.sha256
  ) {
    input.progress(file.sizeBytes);
    return;
  }
  await mkdir(dirname(destination), { recursive: true });
  const partial = `${destination}.part`;
  let offset = await modelFileSize(partial);
  if (offset > file.sizeBytes) {
    await rm(partial, { force: true });
    offset = 0;
  }
  if (offset < file.sizeBytes) {
    const response = await input.fetcher(input.url, {
      signal,
      credentials: 'omit',
      redirect: 'error',
      headers: offset ? { Range: `bytes=${offset}-` } : {},
    });
    if (![200, 206].includes(response.status) || !response.body)
      throw new Error('local_model_download_failed');
    if (
      response.status === 206 &&
      response.headers.get('content-range') !==
        `bytes ${offset}-${file.sizeBytes - 1}/${file.sizeBytes}`
    )
      throw new Error('local_model_range_invalid');
    if (response.status === 200) offset = 0;
    const handle = await open(partial, offset ? 'a' : 'w');
    const reader = response.body.getReader();
    try {
      input.progress(offset);
      while (true) {
        signal.throwIfAborted();
        const result = await reader.read();
        if (result.done) break;
        if (offset + result.value.byteLength > file.sizeBytes)
          throw new Error('local_model_size_invalid');
        // 中文：FileHandle.write可能短写，必须完整写入本块才报告进度。
        let written = 0;
        while (written < result.value.byteLength) {
          const n = await handle.write(
            result.value,
            written,
            result.value.byteLength - written
          );
          if (!n.bytesWritten) throw new Error('local_model_write_failed');
          written += n.bytesWritten;
        }
        offset += written;
        input.progress(offset);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      await handle.close();
    }
  }
  signal.throwIfAborted();
  if (offset !== file.sizeBytes) throw new Error('local_model_size_invalid');
  if ((await hashModelFile(partial)) !== file.sha256) {
    await rm(partial, { force: true });
    throw new Error('local_model_checksum_failed');
  }
  await rename(partial, destination);
};
