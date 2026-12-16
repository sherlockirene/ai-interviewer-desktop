// 中文：文件读取前后同样受任务身份约束，防止较慢旧文件覆盖新文件。
import { describe, expect, it, vi } from 'vitest';
import * as extraction from '../DocumentImportFileTask';
import type { DocumentImportFileTask } from '../documentImportTypes';
const setup = () => {
  const parse = vi.fn().mockImplementation(async input => ({ id: input.name, text: input.name, pages: [], warnings: [], completeness: 'complete', source: { name: input.name } }));
  const onReady = vi.fn();
  const notify = vi.fn();
  const create = (extraction as unknown as { createDocumentImportFileTask?: (deps: unknown) => DocumentImportFileTask }).createDocumentImportFileTask;
  expect(create).toBeTypeOf('function');
  const task = create!({ createParser: () => ({ parse, renderPage: vi.fn(), dispose: vi.fn() }), getOcrRoute: () => null, recognize: vi.fn(), onReady, notify, readFile: async (file: { name: string; type: string; arrayBuffer(): Promise<ArrayBuffer> }) => ({ name: file.name, mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) }) });
  return { task, parse, onReady, notify };
};
const file = (name: string) => ({ name, type: 'text/plain', size: 2, arrayBuffer: vi.fn().mockResolvedValue(new Uint8Array([1]).buffer) });
describe('共享文件导入读取边界', () => {
  it('替换文件使较慢的旧读取失效', async () => {
    const { task, onReady, parse } = setup();
    const first = file('first.txt');
    let finish!: (value: ArrayBuffer) => void;
    first.arrayBuffer.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const pending = task.startFile(first);
    expect(task.getState().phase).toBe('validating');
    await task.startFile(file('second.txt'));
    finish(new Uint8Array([1]).buffer);
    await pending;
    expect(parse).toHaveBeenCalledOnce();
    expect(onReady).toHaveBeenCalledWith(expect.objectContaining({ text: 'second.txt' }), expect.any(Function));
  });
  it('读取前拒绝超限文件', async () => {
    const { task, notify } = setup();
    const huge = { ...file('huge.txt'), size: 26 * 1024 * 1024 };
    await task.startFile(huge);
    expect(huge.arrayBuffer).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith('document_file_too_large');
    expect(task.getState().phase).toBe('failed');
  });
  it('读取中取消不再进入解析，读取失败明确通知并允许显式重试', async () => {
    const { task, parse, notify } = setup();
    const source = file('broken.txt');
    source.arrayBuffer.mockRejectedValueOnce(new Error('read failure'));
    await task.startFile(source);
    expect(notify).toHaveBeenCalledWith('document_read_failed');
    await task.retry();
    expect(parse).toHaveBeenCalledOnce();
  });
});
