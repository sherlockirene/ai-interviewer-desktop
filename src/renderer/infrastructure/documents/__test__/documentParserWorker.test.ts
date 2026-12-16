// 中文：验证解析 Worker 请求协议及错误清理，不运行浏览器线程替身解析器。
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DocumentExtraction } from 'shared/documents/types';
import { createBrowserDocumentParser } from '../createBrowserDocumentParser';
import { createDocumentWorkerHandler } from '../documentParser.worker';

afterEach(() => vi.unstubAllGlobals());

describe('解析 Worker 请求边界', () => {
  it('浏览器会话创建模块Worker并注入基于本地页面的资源地址', async () => {
    const worker = { onmessage: null as null | ((event: { data: unknown }) => void), onerror: null, postMessage: vi.fn(), terminate: vi.fn() };
    const Worker = vi.fn(function () { return worker; });
    vi.stubGlobal('Worker', Worker);
    vi.stubGlobal('document', { baseURI: 'file:///app/renderer/index.html' });
    const session = createBrowserDocumentParser();
    expect(Worker).toHaveBeenCalledWith(
      expect.stringContaining('documentParser.worker.ts?worker_file'),
      { type: 'module', name: undefined }
    );
    const pending = session.parse({ name: 'a.txt', bytes: new Uint8Array([1]) });
    expect(worker.postMessage).toHaveBeenCalledWith(expect.objectContaining({ options: { assetBaseUrl: 'file:///app/renderer/document-parser-assets/' } }));
    worker.onmessage?.({ data: { id: 1, value: { id: 'digest' } } });
    await expect(pending).resolves.toMatchObject({ id: 'digest' });
    session.dispose();
  });
  it('将Worker错误阶段写入应用日志，且不记录文件名或原始异常', async () => {
    const worker = { onmessage: null as null | ((event: { data: unknown }) => void), onerror: null as null | ((event: unknown) => void), postMessage: vi.fn(), terminate: vi.fn() };
    const warn = vi.fn();
    vi.stubGlobal('Worker', vi.fn(function () { return worker; }));
    vi.stubGlobal('document', { baseURI: 'file:///app/renderer/index.html' });
    vi.stubGlobal('window', { App: { logger: { warn } }, location: { protocol: 'file:' }, isSecureContext: true });
    const session = createBrowserDocumentParser();
    const parsing = session.parse({ name: 'private-document.md', bytes: new Uint8Array([1]) });
    worker.onerror?.({ message: 'C:\\private-document.md was unreadable' });
    await expect(parsing).rejects.toMatchObject({ reason: 'document_corrupted' });
    expect(warn).toHaveBeenCalledWith('document_import.parser_diagnostic', {
      stage: 'worker_runtime_error',
      operation: 'parse',
      requestId: 1,
      reason: 'worker_error',
      rendererProtocol: 'file:',
      isSecureContext: true,
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private-document.md');
  });
  it('解析成功后保存当前输入供按需页面渲染，并按请求序号响应', async () => {
    const document: DocumentExtraction = { id: 'digest', text: '正文', pages: [], source: { name: 'resume.pdf', mimeType: 'application/pdf', byteLength: 1, format: 'pdf' }, warnings: [], completeness: 'complete' };
    const image = { image: new Uint8Array([1]), format: 'image/png' as const, width: 10, height: 20, source: 'document' as const };
    const parse = vi.fn(async () => document);
    const renderer = {
      setInput: vi.fn(async () => undefined),
      renderPage: vi.fn(async () => image),
      dispose: vi.fn(async () => undefined),
    };
    const postMessage = vi.fn();
    const handler = createDocumentWorkerHandler({ parse, renderer, postMessage });
    const input = { name: 'resume.pdf', bytes: new Uint8Array([1]), mimeType: 'application/pdf' };
    const options = { assetBaseUrl: 'file:///app/document-parser-assets/' };
    await handler.handle({ id: 1, kind: 'parse', input, options });
    expect(parse).toHaveBeenCalledWith(input, options);
    expect(renderer.setInput).toHaveBeenCalledWith(input, options);
    expect(postMessage).toHaveBeenLastCalledWith({ id: 1, value: document });
    await handler.handle({ id: 2, kind: 'render', pageNumber: 2 });
    expect(renderer.renderPage).toHaveBeenCalledWith(2);
    expect(postMessage).toHaveBeenLastCalledWith({ id: 2, value: image });
    await handler.dispose();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
  });

  it('解析失败保持有限错误协议，不泄露库消息或覆盖当前输入', async () => {
    const parse = vi.fn(async () => { throw Object.assign(new Error('private content'), { reason: 'document_encrypted', code: 'fatal' }); });
    const renderer = { setInput: vi.fn(), renderPage: vi.fn(), dispose: vi.fn() };
    const postMessage = vi.fn();
    const handler = createDocumentWorkerHandler({ parse, renderer, postMessage });
    await handler.handle({ id: 3, kind: 'parse', input: { name: 'locked.pdf', bytes: new Uint8Array() } });
    expect(postMessage).toHaveBeenCalledWith({ id: 3, error: { reason: 'document_encrypted', code: 'fatal' } });
    expect(renderer.setInput).not.toHaveBeenCalled();
  });
});
