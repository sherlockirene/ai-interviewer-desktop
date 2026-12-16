import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createWorker: vi.fn(),
}));

vi.mock('tesseract.js', () => ({
  createWorker: mocks.createWorker,
}));

import type {
  OcrImageInput,
  OcrProviderResult,
} from 'shared/ocr/types';
import { TesseractOcrProvider } from '../TesseractOcrProvider';

const image: OcrImageInput = {
  /** 中文：取消测试使用的最小截图字节。 */
  image: new Uint8Array([1, 2]),
  /** 中文：取消测试使用 PNG 输入。 */
  format: 'image/png',
  /** 中文：测试截图宽度。 */
  width: 1,
  /** 中文：测试截图高度。 */
  height: 1,
  /** 中文：测试截图来源。 */
  source: 'region',
};

type RecognizeWithOptions = (
  /** 中文：待识别的统一截图输入。 */
  input: OcrImageInput,
  /** 中文：公共执行层传入的请求取消上下文。 */
  options: { signal?: AbortSignal; requestId?: string }
) => Promise<OcrProviderResult>;

describe('TesseractOcrProvider 生命周期', () => {
  let languageDirectory:string;
  beforeEach(async()=>{languageDirectory=await mkdtemp(join(tmpdir(),'tesseract-lifecycle-'));await writeFile(join(languageDirectory,'eng.traineddata'),new Uint8Array([1]));});
  afterEach(async()=>{await rm(languageDirectory,{recursive:true,force:true});});
  beforeEach(() => {
    mocks.createWorker.mockReset();
  });

  it('取消当前识别会终止 Worker，并允许下一次请求重建 Worker', async () => {
    let resolveRecognition: ((value: unknown) => void) | undefined;
    const firstWorker = {
      recognize: vi.fn(
        () =>
          new Promise(resolve => {
            resolveRecognition = resolve;
          })
      ),
      terminate: vi.fn().mockResolvedValue(undefined),
    };
    const secondWorker = {
      recognize: vi.fn().mockResolvedValue({
        data: { text: 'second result', lines: [] },
      }),
      terminate: vi.fn().mockResolvedValue(undefined),
    };
    mocks.createWorker.mockResolvedValueOnce(firstWorker).mockResolvedValueOnce(
      secondWorker
    );

    const provider = new TesseractOcrProvider('eng', { languageDirectory });
    const recognize = provider.recognize.bind(provider) as RecognizeWithOptions;
    const controller = new AbortController();
    const firstRequest = recognize(image, {
      /** 中文：把取消信号传入当前 Tesseract 识别。 */
      signal: controller.signal,
      /** 中文：标识第一条可取消的 OCR 请求。 */
      requestId: 'ocr-tesseract-1',
    });
    const secondRequest = provider.recognize(image);

    await vi.waitFor(() => expect(firstWorker.recognize).toHaveBeenCalled());
    controller.abort();

    const firstOutcome = await Promise.race([
      firstRequest.then(
        () => 'resolved',
        () => 'rejected'
      ),
      new Promise<'pending'>(resolve => {
        setTimeout(() => resolve('pending'), 50);
      }),
    ]);
    expect(firstOutcome).toBe('rejected');
    expect(firstWorker.terminate).toHaveBeenCalledOnce();

    resolveRecognition?.({ data: { text: 'late result', lines: [] } });
    await expect(secondRequest).resolves.toMatchObject({
      text: 'second result',
    });
    expect(mocks.createWorker).toHaveBeenCalledTimes(2);
  });

  it('排队中的已取消请求不会额外创建 Worker', async () => {
    let resolveRecognition: ((value: unknown) => void) | undefined;
    const worker = {
      recognize: vi.fn(
        () =>
          new Promise(resolve => {
            resolveRecognition = resolve;
          })
      ),
      terminate: vi.fn().mockResolvedValue(undefined),
    };
    mocks.createWorker.mockResolvedValue(worker);

    const provider = new TesseractOcrProvider('eng', { languageDirectory });
    const recognize = provider.recognize.bind(provider) as RecognizeWithOptions;
    const activeController = new AbortController();
    const queuedController = new AbortController();
    const activeRequest = recognize(image, {
      /** 中文：保持第一条识别任务运行，制造排队场景。 */
      signal: activeController.signal,
      /** 中文：标识当前运行中的 OCR 请求。 */
      requestId: 'ocr-active-1',
    });
    const queuedRequest = recognize(image, {
      /** 中文：排队任务使用独立取消信号。 */
      signal: queuedController.signal,
      /** 中文：标识尚未开始的排队 OCR 请求。 */
      requestId: 'ocr-queued-1',
    });

    await vi.waitFor(() => expect(worker.recognize).toHaveBeenCalledOnce());
    queuedController.abort();
    activeController.abort();

    await expect(activeRequest).rejects.toMatchObject({ name: 'AbortError' });
    await expect(queuedRequest).rejects.toMatchObject({ name: 'AbortError' });
    expect(mocks.createWorker).toHaveBeenCalledOnce();
    expect(worker.terminate).toHaveBeenCalledOnce();
    resolveRecognition?.({ data: { text: 'late result', lines: [] } });
  });
});
