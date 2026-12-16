// 中文：文档任务只编排解析与既有 OCR，不复制 Provider 或业务入口。
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as extraction from '../DocumentImportTask';
const page = (pageNumber: number, status = 'needs_ocr', text = '') => ({ pageNumber, status, text, method: 'pdf', blocks: [] });
const document = (pages: unknown[]) => ({ id: 'content-hash', text: '原文本', pages, source: { name: 'resume.pdf', format: 'pdf', mimeType: '', byteLength: 10 }, warnings: [], completeness: 'needs_ocr' });
const completedPdf = (pages: ReturnType<typeof page>[]) => ({
  ...document(pages),
  text: pages.map(item => item.text).join('\n\n'),
  completeness: 'complete',
});
const input = { name: 'resume.pdf', bytes: new Uint8Array([1]) };
const localRoute = { domain: 'ocr', providerId: 'local-ppocr', source: 'local', model: 'small', selectionKey: 'selected', fallbackReason: null };
const route = { ...localRoute, providerId: 'aliyun-server', source: 'server' };
const setup = (pages = [page(1, 'text', '文本页'), page(2), page(3, 'blank')]) => {
  const createParserMock = () => ({ parse: vi.fn().mockResolvedValue(document(pages)), renderPage: vi.fn().mockImplementation(async (pageNumber: number) => ({ image: new Uint8Array([pageNumber]), width: 2, height: 2, format: 'image/png', source: 'document' })), dispose: vi.fn() });
  const parser = createParserMock();
  const parsers = [parser];
  const createParser = vi.fn().mockReturnValueOnce(parser).mockImplementation(() => {
    const next = createParserMock();
    parsers.push(next);
    return next;
  });
  const recognize = vi.fn().mockResolvedValue({ text: '识别页', blocks: [], createdAt: 1, source: 'document' });
  const getOcrRoute = vi.fn().mockReturnValue(route);
  const onReady = vi.fn();
  const notify = vi.fn();
  const create = (extraction as unknown as { createDocumentImportTask?: (dependencies: unknown) => {
    start: (input: unknown) => Promise<void>; continueOcr: () => Promise<void>; retry: (encoding?: string) => Promise<void>;
    requestOcrPages?: (pageRange: string) => Promise<void>;
    subscribe: (listener: () => void) => () => void;
    cancel: () => void; invalidate: () => void; acceptPartial: () => Promise<void>;
    getState: () => { phase: string; document?: { text: string; completeness: string }; failedPages?: number[]; errorReason?: string };
  } }).createDocumentImportTask;
  expect(create, '必须有独立于UI的共享导入任务').toBeTypeOf('function');
  const task = create!({ createParser, recognize, getOcrRoute, onReady, notify });
  return { task, parser, parsers, createParser, recognize, getOcrRoute, onReady, notify };
};

afterEach(() => vi.useRealTimers());

describe('文档导入业务生命周期', () => {
  it('解析暂停会终止当前线程，恢复时从缓存的原始字节重新解析', async () => {
    const { task, parser, parsers, createParser, onReady, notify } = setup([
      page(1, 'text', '恢复后的正文'),
    ]);
    parser.parse.mockImplementationOnce(
      (_value, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener(
            'abort',
            () => reject(new Error('document_cancelled')),
            { once: true }
          );
        })
    );
    const controls = task as unknown as {
      pause?: () => void;
      resume?: () => Promise<void>;
      getState: () => { phase: string; pausedStage?: string };
    };

    const parsing = task.start(input);
    await vi.waitFor(() => expect(parser.parse).toHaveBeenCalledOnce());
    expect(controls.pause).toBeTypeOf('function');
    controls.pause?.();
    await parsing;

    expect(parser.dispose).toHaveBeenCalledOnce();
    expect(controls.getState()).toMatchObject({
      phase: 'paused',
      pausedStage: 'parsing',
    });
    expect(controls.resume).toBeTypeOf('function');
    await controls.resume?.();

    expect(createParser).toHaveBeenCalledTimes(2);
    expect(parsers.at(-1)?.parse).toHaveBeenCalledExactlyOnceWith(
      input,
      expect.objectContaining({ encoding: undefined })
    );
    expect(controls.getState().phase).toBe('preview');
    expect(onReady).toHaveBeenCalledOnce();
    expect(onReady.mock.calls[0]?.[0]).toMatchObject({
      source: { name: 'resume.pdf' },
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it('OCR 在当前页请求安全结束后暂停，恢复只执行剩余扫描页', async () => {
    const { task, parser, recognize } = setup([page(1), page(2)]);
    const controls = task as unknown as {
      pause?: () => void;
      resume?: () => Promise<void>;
      getState: () => {
        phase: string;
        pausedStage?: string;
        pauseRequested?: boolean;
        completedPages?: number;
      };
    };
    await task.start(input);
    let finishPage: ((value: { text: string }) => void) | undefined;
    recognize.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishPage = resolve;
        })
    );

    const recognizing = task.continueOcr();
    await vi.waitFor(() => expect(recognize).toHaveBeenCalledOnce());
    expect(controls.pause).toBeTypeOf('function');
    controls.pause?.();
    expect(controls.getState()).toMatchObject({
      phase: 'ocr',
      pauseRequested: true,
    });
    finishPage?.({ text: '已确认的第一页' });
    await recognizing;

    expect(controls.getState()).toMatchObject({
      phase: 'paused',
      pausedStage: 'ocr',
      completedPages: 1,
      ocrTargetPages: [1, 2],
    });
    expect(parser.renderPage.mock.calls.map(([pageNumber]) => pageNumber)).toEqual([
      1,
    ]);

    await controls.resume?.();

    expect(parser.renderPage.mock.calls.map(([pageNumber]) => pageNumber)).toEqual([
      1, 2,
    ]);
    expect(recognize).toHaveBeenCalledTimes(2);
    expect(task.getState().phase).toBe('preview');
  });

  it('移除当前文件只清理导入任务，不回滚已写入的业务原文', async () => {
    const { task, onReady, parser } = setup([
      page(1, 'text', '已导入的正文'),
    ]);
    const controls = task as unknown as {
      remove?: () => void;
      getState: () => { phase: string; fileName?: string };
    };
    await task.start(input);

    expect(controls.remove).toBeTypeOf('function');
    controls.remove?.();

    expect(controls.getState()).toEqual({ phase: 'idle' });
    expect(onReady).toHaveBeenCalledOnce();
    expect(parser.dispose).toHaveBeenCalledOnce();
  });

  it('本地 OCR 路由就绪后自动识别混合 PDF 的扫描页', async () => {
    const { task, parser, recognize, onReady, getOcrRoute } = setup();
    getOcrRoute.mockReturnValue(localRoute);
    const phases: string[] = [];
    task.subscribe(() => phases.push(task.getState().phase));
    await task.start(input);

    expect(parser.renderPage).toHaveBeenCalledExactlyOnceWith(2, expect.anything());
    expect(recognize).toHaveBeenCalledOnce();
    expect(task.getState()).toMatchObject({ phase: 'preview', document: { text: '文本页\n\n识别页', completeness: 'complete' } });
    expect(phases).not.toContain('waiting_ocr');
    expect(onReady).toHaveBeenCalledOnce();
    expect(parser.dispose).toHaveBeenCalledOnce();
  });

  it('本地自动 OCR 与解析阶段共用一份任务超时预算', async () => {
    vi.useFakeTimers();
    const { task, recognize, getOcrRoute } = setup([page(1)]);
    getOcrRoute.mockReturnValue(localRoute);
    recognize.mockImplementation(
      (_request, signal: AbortSignal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('cancelled')))
        )
    );

    const pending = task.start(input);
    for (let index = 0; index < 8 && !recognize.mock.calls.length; index += 1)
      await Promise.resolve();

    expect(recognize).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(1);
    task.cancel();
    await pending;
  });

  it.each(['byok', 'server'] as const)(
    '%s OCR 在用户确认前不发起识别',
    async source => {
      const { task, recognize, getOcrRoute } = setup([page(1)]);
      getOcrRoute.mockReturnValue({
        ...route,
        providerId: `aliyun-${source}`,
        source,
      });

      await task.start(input);

      expect(task.getState().phase).toBe('waiting_ocr');
      expect(recognize).not.toHaveBeenCalled();

      await task.continueOcr();

      expect(recognize).toHaveBeenCalledOnce();
    }
  );

  it.each(['byok', 'server'] as const)(
    '%s 图文混合页先确认，再保留文字层并识别图片',
    async source => {
      const { task, recognize, getOcrRoute } = setup([page(1, 'needs_ocr', '原始文字')]);
      getOcrRoute.mockReturnValue({ ...route, source, providerId: `cloud-${source}` });
      await task.start(input);
      expect(task.getState().phase).toBe('waiting_ocr');
      expect(recognize).not.toHaveBeenCalled();
      await task.continueOcr();
      expect(task.getState()).toMatchObject({ phase: 'preview', document: { text: '原始文字\n识别页' } });
    }
  );

  it('没有设置OCR时保留文件，配置后继续不会重新解析', async () => {
    const { task, parser, recognize, getOcrRoute, notify } = setup();
    getOcrRoute.mockReturnValueOnce(null);
    await task.start(input);
    expect(task.getState().phase).toBe('waiting_ocr');
    expect(notify).toHaveBeenCalledWith('document_ocr_not_configured');
    expect(recognize).not.toHaveBeenCalled();
    await task.continueOcr();
    expect(parser.parse).toHaveBeenCalledOnce();
    expect(task.getState().phase).toBe('waiting_ocr');
    expect(recognize).not.toHaveBeenCalled();
    await task.continueOcr();
    expect(task.getState().phase).toBe('preview');
  });

  it('在OCR开始时冻结路由，各页不会混入新设置', async () => {
    const { task, recognize, getOcrRoute } = setup([page(1), page(2)]);
    await task.start(input);
    recognize.mockImplementationOnce(async () => {
      getOcrRoute.mockReturnValue({ ...route, providerId: 'another', source: 'server' });
      return { text: '第一页' };
    });
    await task.continueOcr();
    expect(recognize.mock.calls.map(call => call[0].route.providerId)).toEqual(['aliyun-server', 'aliyun-server']);
  });

  it('失败页保留成功结果，显式重试只识别失败页', async () => {
    const { task, recognize, onReady } = setup([page(1), page(2)]);
    await task.start(input);
    recognize.mockResolvedValueOnce({ text: '第一成功页' }).mockRejectedValueOnce(new Error('failure'));
    await task.continueOcr();
    expect(task.getState()).toMatchObject({ phase: 'partial', failedPages: [2], document: { completeness: 'partial' } });
    expect(onReady).not.toHaveBeenCalled();
    let finishRetry: ((value: { text: string }) => void) | undefined;
    recognize.mockImplementationOnce(() => new Promise(resolve => { finishRetry = resolve; }));
    const retrying = task.retry();
    await vi.waitFor(() => expect(recognize).toHaveBeenCalledTimes(3));
    expect(task.getState()).toMatchObject({ phase: 'ocr', ocrTargetPages: [2], failedPages: [] });
    finishRetry?.({ text: '第二成功页' });
    await retrying;
    expect(recognize).toHaveBeenCalledTimes(3);
    expect(task.getState().phase).toBe('preview');
    expect(onReady).toHaveBeenCalledOnce();
  });

  it('接受部分结果必须由明确动作触发', async () => {
    const { task, recognize, onReady } = setup([page(1, 'text', '保留正文'), page(2)]);
    await task.start(input);
    recognize.mockRejectedValueOnce(new Error('failure'));
    await task.continueOcr();
    expect(onReady).not.toHaveBeenCalled();
    await task.acceptPartial();
    expect(onReady).toHaveBeenCalledWith(expect.objectContaining({ completeness: 'partial', text: '保留正文' }), expect.any(Function));
  });

  it('目标编辑/切换/删除使迟到解析无效且销毁线程', async () => {
    const { task, parser, onReady } = setup();
    let finish: (value: unknown) => void = () => {};
    parser.parse.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const pending = task.start(input);
    task.invalidate();
    finish({ ...document([page(1, 'text', '旧结果')]), completeness: 'complete', text: '旧结果' });
    await pending;
    expect(onReady).not.toHaveBeenCalled();
    expect(task.getState().phase).toBe('cancelled');
    expect(parser.dispose).toHaveBeenCalledOnce();
  });

  it('取消OCR传递底层signal并停止后续页面', async () => {
    const { task, recognize, parser, onReady } = setup([page(1), page(2)]);
    await task.start(input);
    recognize.mockImplementationOnce((_request, signal: AbortSignal) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('cancel')))));
    const pending = task.continueOcr();
    await vi.waitFor(() => expect(recognize).toHaveBeenCalledOnce());
    task.cancel();
    await pending;
    expect(recognize.mock.calls[0][1].aborted).toBe(true);
    expect(recognize).toHaveBeenCalledOnce();
    expect(onReady).not.toHaveBeenCalled();
    expect(parser.dispose).toHaveBeenCalledOnce();
  });

  it('编码恢复由用户选择触发，不自动猜测', async () => {
    const { task, parser, parsers, recognize } = setup([page(1, 'text', '恢复中文')]);
    parser.parse.mockRejectedValueOnce({ reason: 'document_encoding_required' });
    await task.start(input);
    expect(task.getState()).toMatchObject({ phase: 'failed', errorReason: 'document_encoding_required' });
    await task.retry('gb18030');
    expect(parsers.at(-1)?.parse.mock.calls.at(-1)?.[1]).toMatchObject({ encoding: 'gb18030' });
    expect(recognize).not.toHaveBeenCalled();
  });
  it('完整任务达到十分钟预算时取消底层OCR并报超时', async () => {
    vi.useFakeTimers();
    const { task, recognize, parser, onReady } = setup([page(1), page(2)]);
    await task.start(input);
    let activeSignal: AbortSignal | undefined;
    recognize.mockImplementationOnce((_request, signal: AbortSignal) => {
      activeSignal = signal;
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('stopped'))));
    });
    const pending = task.continueOcr();
    await vi.advanceTimersByTimeAsync(600_000);
    await pending;
    expect(activeSignal?.aborted).toBe(true);
    expect(task.getState()).toMatchObject({ phase: 'failed', errorReason: 'document_timeout' });
    expect(onReady).not.toHaveBeenCalled();
    expect(parser.dispose).toHaveBeenCalledOnce();
  });

  it('异步业务持久化持有的提交门禁在目标失效后返回false', async () => {
    const { task, parser, onReady } = setup([page(1, 'text', '新文档')]);
    parser.parse.mockResolvedValueOnce({ ...document([page(1, 'text', '新文档')]), text: '新文档', completeness: 'complete' });
    let gate: (() => boolean) | undefined;
    onReady.mockImplementationOnce((_value, canCommit) => { gate = canCommit; });
    await task.start(input);
    expect(gate?.()).toBe(true);
    task.invalidate();
    expect(gate?.()).toBe(false);
  });

  it('确认前设置换成收费来源时先刷新提示，不按旧提示直接收费', async () => {
    const { task, recognize, getOcrRoute } = setup([page(1)]);
    await task.start(input);
    getOcrRoute.mockReturnValue({ ...route, source: 'server', providerId: 'cloud' });
    await task.continueOcr();
    expect(recognize).not.toHaveBeenCalled();
    expect(task.getState()).toMatchObject({ phase: 'waiting_ocr', ocrSource: 'server', ocrProviderName: 'cloud' });
    await task.continueOcr();
    expect(recognize).toHaveBeenCalledOnce();
  });

  it('成功文本 PDF 可显式选择页重识别，只处理去重排序后的指定页', async () => {
    const pages = Array.from({ length: 5 }, (_, index) =>
      page(index + 1, 'text', `第 ${index + 1} 页`)
    );
    const { task, parsers, createParser, recognize } = setup(pages);
    parsers[0].parse.mockResolvedValueOnce(completedPdf(pages));

    await task.start(input);

    expect(task.getState()).toMatchObject({
      phase: 'preview',
      canReRecognizePages: true,
    });
    expect(task.requestOcrPages).toBeTypeOf('function');
    await task.requestOcrPages?.(' 4,2-3,2 ');

    expect(task.getState()).toMatchObject({
      phase: 'waiting_ocr',
      ocrTargetPages: [2, 3, 4],
    });

    expect(createParser).toHaveBeenCalledTimes(2);
    expect(parsers[1].parse).toHaveBeenCalledOnce();
    expect(recognize).not.toHaveBeenCalled();
    await task.continueOcr();

    expect(parsers[1].renderPage.mock.calls.map(([pageNumber]) => pageNumber))
      .toEqual([2, 3, 4]);
    expect(recognize).toHaveBeenCalledTimes(3);
  });

  it('页范围没有有效页时不重建解析器，也不启动 OCR', async () => {
    const pages = [page(1, 'text', '第一页'), page(2, 'text', '第二页')];
    const { task, parser, createParser, recognize, getOcrRoute } = setup(pages);
    parser.parse.mockResolvedValueOnce(completedPdf(pages));
    await task.start(input);

    expect(task.requestOcrPages).toBeTypeOf('function');
    await task.requestOcrPages?.('not-a-page');

    expect(createParser).toHaveBeenCalledOnce();
    expect(getOcrRoute).not.toHaveBeenCalled();
    expect(recognize).not.toHaveBeenCalled();
    expect(task.getState().phase).toBe('preview');
  });

  it('取消按页 OCR 不覆盖之前已经交付的业务正文', async () => {
    const pages = [page(1, 'text', '旧第一页'), page(2, 'text', '旧第二页')];
    const { task, parsers, onReady, recognize } = setup(pages);
    parsers[0].parse.mockResolvedValueOnce(completedPdf(pages));
    await task.start(input);
    const oldDraftText = onReady.mock.calls[0]?.[0].text;
    await task.requestOcrPages?.('2');

    let finishRecognition: ((value: { text: string }) => void) | undefined;
    recognize.mockImplementationOnce(() => new Promise(resolve => {
      finishRecognition = resolve;
    }));
    const pending = task.continueOcr();
    await vi.waitFor(() => expect(recognize).toHaveBeenCalledOnce());
    task.cancel();
    finishRecognition?.({ text: '新识别第二页' });
    await pending;

    expect(onReady).toHaveBeenCalledOnce();
    expect(onReady.mock.calls[0]?.[0].text).toBe(oldDraftText);
    expect(recognize.mock.calls[0]?.[1].aborted).toBe(true);
  });

});
