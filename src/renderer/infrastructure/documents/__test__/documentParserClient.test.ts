// 中文：解析 Worker 的真实生命周期边界，替身仅代表跨线程传输。
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as extraction from '../documentParserClient';

class WorkerPort {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  messages: unknown[] = [];
  terminate = vi.fn();
  postMessage(message: unknown) { this.messages.push(message); }
  reply(value: unknown) {
    const request = this.messages.at(-1) as { id: number };
    this.onmessage?.({ data: { id: request.id, value } });
  }
}
const input = { name: 'resume.txt', mimeType: 'text/plain', bytes: new TextEncoder().encode('简历') };
const create = (worker: WorkerPort, timeoutMs = 1000, onDiagnostic?: (event: unknown) => void) => {
  const factory = (extraction as unknown as { createDocumentParserSession?: (options: unknown) => {
    parse: (input: unknown, options?: unknown) => Promise<unknown>;
    renderPage: (page: number, options?: unknown) => Promise<unknown>;
    dispose: () => void;
  } }).createDocumentParserSession;
  expect(factory, '必须提供可销毁的隔离解析会话').toBeTypeOf('function');
  return factory!({ createWorker: () => worker, timeoutMs, onDiagnostic });
};
afterEach(() => vi.useRealTimers());

describe('隔离文档解析会话', () => {
  it('完成解析后保留会话供逐页渲染，销毁才终止 Worker', async () => {
    const worker = new WorkerPort();
    const session = create(worker);
    const parsing = session.parse(input);
    expect(worker.messages[0]).toMatchObject({ kind: 'parse', input });
    worker.reply({ text: '简历', pages: [] });
    await expect(parsing).resolves.toMatchObject({ text: '简历' });
    const rendering = session.renderPage(2);
    expect(worker.messages[1]).toMatchObject({ kind: 'render', pageNumber: 2 });
    worker.reply({ image: new Uint8Array([1]), width: 800, height: 1000, source: 'document' });
    await expect(rendering).resolves.toMatchObject({ width: 800 });
    expect(worker.terminate).not.toHaveBeenCalled();
    session.dispose();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('取消时真正终止底层 Worker，迟到结果不能成功', async () => {
    const worker = new WorkerPort();
    const session = create(worker);
    const controller = new AbortController();
    const parsing = session.parse(input, { signal: controller.signal });
    const rejection = expect(parsing).rejects.toMatchObject({ reason: 'document_cancelled' });
    controller.abort();
    worker.reply({ text: '不应成功' });
    await rejection;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    await expect(session.renderPage(1)).rejects.toMatchObject({ reason: 'document_cancelled' });
  });

  it('超时销毁线程并拒绝当前请求', async () => {
    vi.useFakeTimers();
    const worker = new WorkerPort();
    const session = create(worker, 20);
    const rejection = expect(session.parse(input)).rejects.toMatchObject({ reason: 'document_timeout' });
    await vi.advanceTimersByTimeAsync(20);
    await rejection;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('透传可恢复的格式错误，线程崩溃也结束待处理请求', async () => {
    const worker = new WorkerPort();
    const session = create(worker);
    const parsing = session.parse(input);
    const request = worker.messages[0] as { id: number };
    worker.onmessage?.({ data: { id: request.id, error: { reason: 'document_encrypted', code: 'fatal' } } });
    await expect(parsing).rejects.toMatchObject({ reason: 'document_encrypted' });
    const rendering = session.renderPage(1);
    worker.onerror?.({ message: 'thread failed' });
    await expect(rendering).rejects.toMatchObject({ reason: 'document_corrupted' });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('记录Worker异常阶段和操作，但不记录底层异常文本', async () => {
    const worker = new WorkerPort();
    const onDiagnostic = vi.fn();
    const session = create(worker, 1000, onDiagnostic);
    const parsing = session.parse(input);
    worker.onerror?.({ message: 'C:\\Users\\kun\\private-document.md content leaked' });
    await expect(parsing).rejects.toMatchObject({ reason: 'document_corrupted' });
    expect(onDiagnostic).toHaveBeenCalledWith({
      stage: 'worker_runtime_error',
      operation: 'parse',
      requestId: 1,
      reason: 'worker_error',
    });
    expect(JSON.stringify(onDiagnostic.mock.calls)).not.toContain('private-document.md');
  });

  it('记录解析器返回的有限错误原因，便于区分文件校验与线程故障', async () => {
    const worker = new WorkerPort();
    const onDiagnostic = vi.fn();
    const session = create(worker, 1000, onDiagnostic);
    const parsing = session.parse(input);
    const request = worker.messages[0] as { id: number };
    worker.onmessage?.({ data: { id: request.id, error: { reason: 'document_encoding_required', code: 'fatal' } } });
    await expect(parsing).rejects.toMatchObject({ reason: 'document_encoding_required' });
    expect(onDiagnostic).toHaveBeenCalledWith({
      stage: 'worker_response_error',
      operation: 'parse',
      requestId: 1,
      reason: 'document_encoding_required',
    });
  });
});
