// 中文：生成可在生产 file:// renderer 内执行的真实 Worker 探针。
import type { DocumentParserPackagedSmokePaths } from './documentParserPackagedSmoke.helpers';

/** 中文：在 renderer 内只使用生产 Worker 消息协议执行真实文件解析。 */
export async function rendererProbe(
  /** 中文：生产 Worker URL、离线资源 URL 和真实夹具字节。 */
  payload: {
    /** 中文：从生产 assets 目录定位到的 Worker 文件 URL。 */
    workerUrl: string;
    /** 中文：与应用编译输出同源的 PDF.js 离线资源目录。 */
    assetBaseUrl: string;
    /** 中文：Node 侧读取真实二进制夹具后提供的 base64 内容。 */
    fixtures: Record<
      keyof DocumentParserPackagedSmokePaths['fixtures'],
      string
    >;
  }
) {
  const decode = (base64: string) => {
    const binary = atob(base64);
    return Uint8Array.from(binary, character => character.charCodeAt(0));
  };
  const runStep = async <T>(step: string, operation: () => Promise<T>) => {
    try {
      return await operation();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const reason = /^[a-z0-9_:-]{1,64}$/i.test(message)
        ? message
        : 'document_parser_step_error';
      throw new Error(`document_parser_step_failed:${step}:${reason}`);
    }
  };
  const worker = await runStep(
    'worker_start',
    async () => new Worker(payload.workerUrl, { type: 'module' })
  );
  (
    window as Window & { __documentParserSmokeWorker?: Worker }
  ).__documentParserSmokeWorker = worker;
  let sequence = 0;
  const send = (request: Record<string, unknown>) =>
    new Promise<unknown>((resolveRequest, rejectRequest) => {
      const id = ++sequence;
      const cleanup = () => {
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
      };
      const onMessage = (event: MessageEvent) => {
        if (event.data?.id !== id) return;
        cleanup();
        if (event.data.error) {
          rejectRequest(new Error(event.data.error.reason));
        } else {
          resolveRequest(event.data.value);
        }
      };
      const onError = () => {
        cleanup();
        rejectRequest(new Error('document_parser_worker_transport_failed'));
      };
      const timer = window.setTimeout(() => {
        cleanup();
        rejectRequest(new Error('document_parser_worker_timeout'));
      }, 60_000);
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({ id, ...request });
    });
  const parse = (name: string, base64: string, options = {}) =>
    send({
      kind: 'parse',
      input: { name, bytes: decode(base64) },
      options: { ...options, assetBaseUrl: payload.assetBaseUrl },
    });
  const render = (pageNumber: number) => send({ kind: 'render', pageNumber });
  const parseStep = (
    step: string,
    name: string,
    base64: string,
    options = {}
  ) =>
    runStep(step, async () =>
      extractionSummary(await parse(name, base64, options))
    );
  const renderStep = (step: string, pageNumber: number) =>
    runStep(step, async () => imageSummary(await render(pageNumber)));
  const extractionSummary = (value: unknown) => {
    const parsed = value as {
      text: string;
      completeness: string;
      pages: Array<{ pageNumber: number; status: string; text: string }>;
    };
    return {
      text: parsed.text,
      completeness: parsed.completeness,
      pages: parsed.pages.map(page => ({
        pageNumber: page.pageNumber,
        status: page.status,
        text: page.text,
      })),
    };
  };
  const imageSummary = (value: unknown) => {
    const image = value as {
      format: string;
      source: string;
      width: number;
      height: number;
      image: Uint8Array;
    };
    return {
      format: image.format,
      source: image.source,
      width: image.width,
      height: image.height,
      magic: Array.from(image.image.slice(0, 8)),
    };
  };

  try {
    const text = await parseStep(
      'txt_gb18030',
      '简历.txt',
      payload.fixtures.text,
      { encoding: 'gb18030' }
    );
    const docx = await parseStep('docx', '简历.docx', payload.fixtures.docx);
    const textPdf = await parseStep(
      'text_pdf',
      '简历.pdf',
      payload.fixtures.textPdf
    );
    const mixedPdf = await parseStep(
      'mixed_pdf',
      '混合.pdf',
      payload.fixtures.mixedPdf
    );
    const mixedRender = await renderStep('mixed_pdf_scan_render', 2);
    const png = await parseStep('png', '扫描.png', payload.fixtures.png);
    const pngRender = await renderStep('png_render', 1);
    const exif6 = await parseStep(
      'jpeg_exif6',
      '扫描方向6.jpg',
      payload.fixtures.exif6Jpeg
    );
    const exif6Render = await renderStep('jpeg_exif6_render', 1);
    return {
      protocol: location.protocol,
      workerProtocol: new URL(payload.workerUrl).protocol,
      assetProtocol: new URL(payload.assetBaseUrl).protocol,
      text,
      docx,
      textPdf,
      mixedPdf,
      mixedRender,
      png,
      pngRender,
      exif6,
      exif6Render,
    };
  } finally {
    worker.terminate();
    (
      window as Window & { __documentParserSmokeWorker?: Worker }
    ).__documentParserSmokeWorker = undefined;
  }
}
