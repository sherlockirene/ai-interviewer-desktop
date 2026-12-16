// @vitest-environment jsdom
// 中文：知识 UI 适配只订阅快照与转发显式动作，不自行读取文件或调用模型。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import {
  useKnowledgeDocumentImport,
  type KnowledgeDocumentImportRuntime,
  type KnowledgeDocumentImportViewState,
} from '../useKnowledgeDocumentImport';

const mounted: Array<{ root: ReturnType<typeof createRoot>; container: HTMLDivElement }> = [];
afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
});

const setup = () => {
  let state: KnowledgeDocumentImportViewState = { fileImport: { phase: 'idle' }, jobs: [] };
  const listeners = new Set<() => void>();
  const unsubscribe = vi.fn();
  const runtime = {
    getState: () => state,
    subscribe: vi.fn((listener: () => void) => {
      listeners.add(listener);
      return () => { unsubscribe(); listeners.delete(listener); };
    }),
    begin: vi.fn(async (_input: { name: string; file: File }) => undefined),
    beginBatch: vi.fn(async (_input: { name: string; files: File[] }) => undefined),
    continueOcr: vi.fn(async () => undefined),
    requestOcrPages: vi.fn(async (_pageRange: string) => undefined),
    retryFile: vi.fn(async (_encoding?: 'utf-8' | 'gb18030') => undefined),
    acceptPartial: vi.fn(async () => undefined),
    pauseFile: vi.fn(),
    resumeFile: vi.fn(async () => undefined),
    cancelFile: vi.fn(),
    removeFile: vi.fn(),
    confirm: vi.fn(async () => undefined),
    openPreview: vi.fn(async (_id: string) => undefined),
    retryJob: vi.fn(async (_id: string) => undefined),
    pauseJob: vi.fn(async (_id: string) => undefined),
    resumeJob: vi.fn(async (_id: string) => undefined),
    cancelJob: vi.fn(async (_id: string) => undefined),
    removeKnowledgeBase: vi.fn(async (_id: string) => undefined),
    restore: vi.fn(async () => undefined),
  } satisfies KnowledgeDocumentImportRuntime;
  let result: ReturnType<typeof useKnowledgeDocumentImport>;
  const Harness = () => { result = useKnowledgeDocumentImport(runtime); return null; };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  act(() => root.render(<Harness />));
  return {
    runtime, unsubscribe, root,
    get value() { return result.knowledgeImport; },
    publish(next: KnowledgeDocumentImportViewState) {
      act(() => { state = next; for (const listener of listeners) listener(); });
    },
  };
};

describe('知识文档 UI 状态适配', () => {
  it('挂载只恢复存档，不自动确认或重试Provider任务', () => {
    const context = setup();
    expect(context.value.state.fileImport.phase).toBe('idle');
    expect(context.runtime.restore).toHaveBeenCalledTimes(1);
    expect(context.runtime.confirm).not.toHaveBeenCalled();
    expect(context.runtime.retryJob).not.toHaveBeenCalled();
    expect(context.runtime.continueOcr).not.toHaveBeenCalled();
  });

  it('状态更新保留可折叠正文和真实索引任务，不能自动触发Embedding', () => {
    const context = setup();
    const fixture = knowledgePrepareFixture();
    const state: KnowledgeDocumentImportViewState = {
      fileImport: { phase: 'preview' },
      preview: { name: '知识资料', text: fixture.document.text, source: 'byok', model: 'frozen-model', characters: fixture.document.text.length },
      jobs: [{ ...fixture, documentVersion: fixture.document.id, acceptedPartial: false, chunks: [], status: 'interrupted', revision: 0, createdAt: 1, updatedAt: 1 }],
    };
    context.publish(state);
    expect(context.value.state).toEqual(state);
    expect(context.runtime.confirm).not.toHaveBeenCalled();
    expect(context.runtime.retryJob).not.toHaveBeenCalled();
  });

  it('文件解析和正文确认是两个显式动作', async () => {
    const context = setup();
    const input = { name: '知识资料', file: new File(['text'], 'notes.txt') };
    await act(async () => context.value.begin(input));
    expect(context.runtime.begin).toHaveBeenCalledExactlyOnceWith(input);
    expect(context.runtime.confirm).not.toHaveBeenCalled();
    await act(async () => context.value.confirm());
    expect(context.runtime.confirm).toHaveBeenCalledTimes(1);
  });

  it('恢复和索引控制完整转发编码与稳定任务身份', async () => {
    const context = setup();
    await act(async () => {
      await context.value.continueOcr();
      await context.value.requestOcrPages(' 2,4-5 ');
      await context.value.retryFile('gb18030');
      await context.value.acceptPartial();
      context.value.pauseFile();
      await context.value.resumeFile();
      context.value.cancelFile();
      context.value.removeFile();
      await context.value.openPreview('job-3');
      await context.value.retryJob('job-1');
      await context.value.pauseJob('job-4');
      await context.value.resumeJob('job-5');
      await context.value.cancelJob('job-2');
      await context.value.removeKnowledgeBase('kb-1');
    });
    expect(context.runtime.continueOcr).toHaveBeenCalledTimes(1);
    expect(context.runtime.requestOcrPages).toHaveBeenCalledWith(' 2,4-5 ', undefined);
    expect(context.runtime.retryFile).toHaveBeenCalledWith('gb18030', undefined);
    expect(context.runtime.acceptPartial).toHaveBeenCalledTimes(1);
    expect(context.runtime.pauseFile).toHaveBeenCalledTimes(1);
    expect(context.runtime.resumeFile).toHaveBeenCalledTimes(1);
    expect(context.runtime.cancelFile).toHaveBeenCalledTimes(1);
    expect(context.runtime.removeFile).toHaveBeenCalledTimes(1);
    expect(context.runtime.openPreview).toHaveBeenCalledWith('job-3');
    expect(context.runtime.retryJob).toHaveBeenCalledWith('job-1');
    expect(context.runtime.pauseJob).toHaveBeenCalledWith('job-4');
    expect(context.runtime.resumeJob).toHaveBeenCalledWith('job-5');
    expect(context.runtime.cancelJob).toHaveBeenCalledWith('job-2');
    expect(context.runtime.removeKnowledgeBase).toHaveBeenCalledWith('kb-1');
  });

  it('离开页面只取消订阅，不销毁Application单例持有的任务', () => {
    const context = setup();
    act(() => context.root.unmount());
    mounted.splice(mounted.findIndex(item => item.root === context.root), 1);
    expect(context.unsubscribe).toHaveBeenCalledTimes(1);
    expect(context.runtime.cancelFile).not.toHaveBeenCalled();
    expect(context.runtime.cancelJob).not.toHaveBeenCalled();
  });
});
