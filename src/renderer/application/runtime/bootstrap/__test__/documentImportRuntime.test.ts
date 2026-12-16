// 中文：生产组合根使用本地 OCR 自动识别，并将取消传回原 OCR 桥接。
import { describe, expect, it, vi } from 'vitest';
import { createDocumentImportRuntime } from '../documentImportRuntime';

/** 中文：设置页已选择且已部署的本地 OCR 路由。 */
const route = {
  domain: 'ocr',
  providerId: 'local-ppocr',
  source: 'local',
  model: 'small',
  selectionKey: 'selected',
  fallbackReason: null,
};

/** 中文：需要本地 OCR 的单页扫描文档解析结果。 */
const document = {
  id: 'hash',
  text: '',
  pages: [
    {
      pageNumber: 1,
      text: '',
      method: 'ocr',
      blocks: [],
      status: 'needs_ocr',
    },
  ],
  source: { name: 'scan.png' },
  warnings: [],
  completeness: 'needs_ocr',
};

const setup = () => {
  const bridge = {
    recognizeScreenshot: vi.fn().mockResolvedValue({
      text: '图片识字',
      blocks: [],
      createdAt: 1,
      source: 'file',
    }),
    cancelRecognition: vi.fn().mockResolvedValue(true),
  };
  const notify = vi.fn();
  const runtime = createDocumentImportRuntime as unknown as (
    /** 中文：生产任务只需提交已识别的文档正文。 */
    options: unknown,
    /** 中文：测试替换解析器、设置路由、OCR 桥接和通知中心。 */
    dependencies: unknown
  ) => {
    /** 中文：文件导入调用方可使用的最小运行时能力。 */
    startFile: (file: unknown) => Promise<void>;
    /** 中文：中止当前任务及其底层 OCR 请求。 */
    cancel: () => void;
    /** 中文：读取当前任务阶段。 */
    getState: () => { phase: string };
  };
  const task = runtime(
    { onReady: vi.fn() },
    {
      createParser: () => ({
        parse: vi.fn().mockResolvedValue(document),
        renderPage: vi.fn().mockResolvedValue({
          image: new Uint8Array([1]),
          width: 2,
          height: 3,
          format: 'image/png',
          source: 'file',
        }),
        dispose: vi.fn(),
      }),
      getOcrRoute: () => route,
      ocr: bridge,
      notificationCenter: { notify },
    }
  );
  return { task, bridge, notify };
};

/** 中文：运行时文件对象只保留导入所需的最小属性。 */
const file = {
  name: 'scan.png',
  type: 'image/png',
  size: 1,
  arrayBuffer: async () => new Uint8Array([1]).buffer,
};

describe('文档生产运行时', () => {
  it('本地 OCR 路由在文件解析后自动通过现有桥接识别', async () => {
    const { task, bridge } = setup();

    await task.startFile(file);

    expect(bridge.recognizeScreenshot).toHaveBeenCalledWith(
      expect.objectContaining({
        route,
        requestKey: expect.stringMatching(/^document:hash:\d+:1$/),
        input: expect.objectContaining({ source: 'file' }),
        timeoutMs: 60_000,
      })
    );
    expect(task.getState().phase).toBe('preview');
  });

  it('取消自动识别会按同一业务 requestKey 通知原 OCR 执行层', async () => {
    const { task, bridge } = setup();
    bridge.recognizeScreenshot.mockImplementationOnce(
      () => new Promise(() => {})
    );

    const pending = task.startFile(file);
    await vi.waitFor(() =>
      expect(bridge.recognizeScreenshot).toHaveBeenCalledOnce()
    );
    task.cancel();
    await pending;

    expect(bridge.cancelRecognition).toHaveBeenCalledWith(
      bridge.recognizeScreenshot.mock.calls[0]?.[0].requestKey
    );
  });
});
