// Tesseract.js OCR provider implementation for the main-process runtime.
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { createWorker } from 'tesseract.js';

import type {
  OcrImageInput,
  OcrProvider,
  OcrProviderExecutionOptions,
  OcrProviderResult,
} from 'shared/ocr/types';

import { mapTesseractLinesToBlocks } from './tesseract/mapTesseractLines';

type TesseractWorker = Awaited<ReturnType<typeof createWorker>>;

type TesseractRecognizeResult = {
  data?: {
    text?: string;
    lines?: Parameters<typeof mapTesseractLinesToBlocks>[0];
  };
};

const createOcrAbortError = (): DOMException =>
  new DOMException('OCR recognition cancelled', 'AbortError');

/**
 * OCR provider backed by Tesseract.js for local OCR execution.
 */
export class TesseractOcrProvider implements OcrProvider {
  private workerPromise: Promise<TesseractWorker> | null = null;
  /** 中文：让共享 Worker 一次只执行一个识别，取消当前任务不会误伤并发排队任务。 */
  private recognitionQueue: Promise<void> = Promise.resolve();
  private readonly language: string;

  constructor(
    /** 中文：本次声明的语言组合，不从 Renderer 任意指定。 */
    language = 'eng+chi_sim',
    /** 中文：由本地资源管理器提供的已部署语言目录。 */
    private readonly resources?: { languageDirectory: string }
  ) {
    this.language = language;
  }

  private async getWorker(): Promise<TesseractWorker> {
    if (!this.resources?.languageDirectory)
      throw new Error('ocr_local_resources_missing');
    if (!this.workerPromise) {
      const directory = this.resources.languageDirectory;
      this.workerPromise = (async () => {
        for (const code of this.language.split('+')) {
          if (!/^[a-z_]+$/.test(code))
            throw new Error('ocr_local_language_invalid');
          await access(join(directory, `${code}.traineddata`));
        }
        // 中文：Electron 的 langPath 走 URL 分支；只读缓存直接由 Node 读受控磁盘文件。
        // 中文：即使文件在预检后丢失，SDK 下载回退也指向不支持的协议，绝不访问 CDN。
        return createWorker(this.language, 1, {
          cachePath: directory,
          langPath: 'local-ocr://offline-only',
          cacheMethod: 'readOnly',
          gzip: false,
          errorHandler: () => undefined,
        });
      })().catch(error => {
        this.workerPromise = null;
        throw error;
      });
    }

    return this.workerPromise;
  }

  private enqueueRecognition<TValue>(
    /** 中文：等待前一个 Tesseract 任务结束后执行当前任务。 */
    task: () => Promise<TValue>
  ): Promise<TValue> {
    const current = this.recognitionQueue.then(task, task);
    this.recognitionQueue = current.then(
      () => undefined,
      () => undefined
    );
    return current;
  }

  /**
   * Performs OCR on image bytes using Tesseract.js.
   */
  async recognize(
    /** 中文：待识别的统一截图输入。 */
    input: OcrImageInput,
    /** 中文：公共执行层传入的取消和请求身份。 */
    options?: OcrProviderExecutionOptions
  ): Promise<OcrProviderResult> {
    if (options?.signal?.aborted) {
      return Promise.reject(createOcrAbortError());
    }

    return this.enqueueRecognition(async () => {
      if (options?.signal?.aborted) {
        throw createOcrAbortError();
      }
      const worker = await this.getWorker();
      if (options?.signal?.aborted) {
        this.workerPromise = null;
        try {
          await worker.terminate();
        } catch {
          // 中文：即使 Worker 已经退出，当前请求仍须保持取消终态。
        }
        throw createOcrAbortError();
      }
      const bufferCtor = (
        globalThis as typeof globalThis & {
          Buffer?: { from: (data: Uint8Array) => unknown };
        }
      ).Buffer;
      const imageBytes = Uint8Array.from(input.image);
      const image = bufferCtor
        ? bufferCtor.from(imageBytes)
        : new Blob([imageBytes]);
      let rejectAbort: ((error: DOMException) => void) | undefined;
      const abortPromise = new Promise<never>((_, reject) => {
        rejectAbort = reject;
      });
      void abortPromise.catch(() => undefined);
      const onAbort = () => rejectAbort?.(createOcrAbortError());
      options?.signal?.addEventListener('abort', onAbort, { once: true });
      const recognition = Promise.resolve().then(
        () => worker.recognize(image) as Promise<TesseractRecognizeResult>
      );
      try {
        if (options?.signal?.aborted) {
          onAbort();
        }
        const result = await Promise.race([recognition, abortPromise]);
        const data = result.data ?? {};

        return {
          text: data.text?.trim(),
          blocks: mapTesseractLinesToBlocks(data.lines),
          createdAt: Date.now(),
          source: input.source,
        };
      } finally {
        options?.signal?.removeEventListener('abort', onAbort);
        if (options?.signal?.aborted) {
          this.workerPromise = null;
          try {
            await worker.terminate();
          } catch {
            // 中文：取消不能因为底层 Worker 重复退出而改变公共终态。
          }
        }
      }
    });
  }
}
