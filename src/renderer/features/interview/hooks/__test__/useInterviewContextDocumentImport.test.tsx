// @vitest-environment jsdom
// 中文：文档导入 hook 仅适配会话槽位、订阅与提交门禁，解析仍由 Application 执行。
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDocumentImportTask } from 'renderer/application/domain/documents/DocumentImportTask';
import type { DocumentImportTask } from 'renderer/application/domain/documents/documentImportTypes';
import type { DocumentExtraction } from 'shared/documents/types';
import { useInterviewContextDocumentImport } from '../useInterviewContextDocumentImport';

/** 中文：创建不含外部 IO 的真实文档结果，用于验证最终草稿消费。 */
const documentResult = (name: string): DocumentExtraction => ({
  id: name,
  text: `${name} 正文`,
  source: { name, mimeType: 'text/plain', format: 'txt', byteLength: 1 },
  pages: [{ pageNumber: 1, text: `${name} 正文`, status: 'text', method: 'text', blocks: [] }],
  warnings: [], completeness: 'complete',
});

/** 中文：由用例显式完成解析，确保取消与迟到回调可以确定复现。 */
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
};

const mounted: Array<{ root: ReturnType<typeof createRoot>; container: HTMLDivElement }> = [];
afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
});

/** 中文：使用真实 Application 任务，替换 Worker/文件 IO 以保持测试确定。 */
const setup = (strict = false) => {
  const notify = vi.fn();
  const onImportResume = vi.fn(async () => undefined);
  const onImportJob = vi.fn(async () => undefined);
  const tasks: Array<{
    /** 中文：创建任务时绑定的会话。 */
    sessionId: string;
    /** 中文：简历或岗位槽位。 */
    slot: 'resume' | 'job';
    /** 中文：真实 Application 任务与测试观察入口。 */
    task: DocumentImportTask & { startFile: ReturnType<typeof vi.fn> };
    /** 中文：尚未完成的确定解析结果。 */
    parsing: ReturnType<typeof deferred<DocumentExtraction>>;
    /** 中文：Worker 释放观察点。 */
    dispose: ReturnType<typeof vi.fn>;
  }> = [];
  const createTask = vi.fn((options: {
    /** 中文：业务任务绑定的会话。 */
    sessionId: string;
    /** 中文：业务任务绑定的资料槽位。 */
    slot: 'resume' | 'job';
    /** 中文：Application 交付文档时执行的业务提交门禁。 */
    onReady: (document: DocumentExtraction, canCommit: () => boolean) => void | Promise<void>;
  }) => {
    const parsing = deferred<DocumentExtraction>();
    const dispose = vi.fn();
    const task = createDocumentImportTask({
      createParser: () => ({ parse: () => parsing.promise, renderPage: vi.fn(), dispose }),
      getOcrRoute: () => null,
      recognize: vi.fn(), notify, onReady: options.onReady,
    });
    const runtime = {
      ...task,
      startFile: vi.fn((file: File) => task.start({ name: file.name, bytes: new Uint8Array([1]), mimeType: file.type })),
    };
    vi.spyOn(runtime, 'invalidate');
    tasks.push({ ...options, task: runtime, parsing, dispose });
    return runtime;
  });
  const deps = { createTask, notify };
  let handle: ReturnType<typeof useInterviewContextDocumentImport>;
  const Harness = ({ sessionId }: { sessionId: string | null }) => {
    handle = useInterviewContextDocumentImport({ sessionId, onImportResume, onImportJob, deps });
    return null;
  };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const render = (sessionId: string | null) => {
    act(() => root.render(strict
      ? <StrictMode><Harness sessionId={sessionId} /></StrictMode>
      : <Harness sessionId={sessionId} />));
  };
  render('session-a');
  const findTask = (slot: 'resume' | 'job', sessionId = 'session-a') => {
    const found = [...tasks].reverse().find(item => item.slot === slot && item.sessionId === sessionId);
    if (!found) throw new Error(`Missing task for ${sessionId}:${slot}`);
    return found;
  };
  return { get handle() { return handle; }, onImportResume, onImportJob, notify, root, render, findTask };
};

describe('useInterviewContextDocumentImport', () => {
  it('已就绪文件切换会话后保留文件卡片且移除后不会恢复', async () => {
    const context = setup();
    act(() => context.handle.onResumeFilesSelected([new File(['a'], 'a.txt')]));
    await act(async () => { context.findTask('resume').parsing.resolve(documentResult('a.txt')); });
    const before = context.handle.resumeDocumentImport.state;
    expect(before.phase).toBe('preview');
    context.render('session-b');
    expect(context.handle.resumeDocumentImport.state.phase).toBe('idle');
    context.render('session-a');
    expect(context.handle.resumeDocumentImport.state).toEqual(before);
    act(() => context.handle.resumeDocumentImport.onRemoveImport?.());
    expect(context.handle.resumeDocumentImport.state.phase).toBe('idle');
    context.render('session-b');
    context.render('session-a');
    expect(context.handle.resumeDocumentImport.state.phase).toBe('idle');
  });
  it('routes selected files to two independent application slots', async () => {
    const context = setup();
    const resume = new File(['resume'], 'resume.txt', { type: 'text/plain' });
    const job = new File(['job'], 'job.txt', { type: 'text/plain' });
    act(() => {
      context.handle.onResumeFilesSelected([resume]);
      context.handle.onJobFilesSelected([job]);
    });
    expect(context.findTask('resume').task.startFile).toHaveBeenCalledExactlyOnceWith(resume);
    expect(context.findTask('job').task.startFile).toHaveBeenCalledExactlyOnceWith(job);
    expect(context.handle.resumeDocumentImport.state.phase).toBe('parsing');
    expect(context.handle.jobDocumentImport.state.phase).toBe('parsing');
    await act(async () => { context.findTask('resume').parsing.resolve(documentResult('resume.txt')); });
    expect(context.onImportResume).toHaveBeenCalledWith('resume.txt 正文', expect.any(Function));
    expect(context.onImportJob).not.toHaveBeenCalled();
    expect(context.handle.jobDocumentImport.state.phase).toBe('parsing');
  });

  it('rejects multiple files through shared feedback without starting a parser', () => {
    const context = setup();
    act(() => context.handle.onResumeFilesSelected([new File(['a'], 'a.txt'), new File(['b'], 'b.txt')]));
    expect(context.notify).toHaveBeenCalledWith('document_file_count_exceeded');
    expect(context.findTask('resume').task.startFile).not.toHaveBeenCalled();
  });

  it('invalidates the previous session before late parsing can update a new draft', async () => {
    const context = setup();
    act(() => context.handle.onResumeFilesSelected([new File(['a'], 'a.txt')]));
    const previous = context.findTask('resume');
    context.render('session-b');
    expect(previous.task.invalidate).toHaveBeenCalled();
    expect(previous.dispose).toHaveBeenCalled();
    await act(async () => { previous.parsing.resolve(documentResult('a.txt')); });
    expect(context.onImportResume).not.toHaveBeenCalled();
    expect(context.handle.resumeDocumentImport.state.phase).toBe('idle');
  });

  it('invalidates only the edited slot and suppresses its late result', async () => {
    const context = setup();
    act(() => {
      context.handle.onResumeFilesSelected([new File(['a'], 'a.txt')]);
      context.handle.onJobFilesSelected([new File(['b'], 'b.txt')]);
      context.handle.invalidateResumeImport();
    });
    expect(context.findTask('resume').task.invalidate).toHaveBeenCalled();
    expect(context.findTask('job').task.invalidate).not.toHaveBeenCalled();
    await act(async () => {
      context.findTask('resume').parsing.resolve(documentResult('a.txt'));
      context.findTask('job').parsing.resolve(documentResult('b.txt'));
    });
    expect(context.onImportResume).not.toHaveBeenCalled();
    expect(context.onImportJob).toHaveBeenCalledWith('b.txt 正文', expect.any(Function));
  });

  it('invalidates both slots on unmount and suppresses a late completion', async () => {
    const context = setup();
    act(() => context.handle.onResumeFilesSelected([new File(['a'], 'a.txt')]));
    act(() => context.root.unmount());
    expect(context.findTask('resume').task.invalidate).toHaveBeenCalled();
    expect(context.findTask('job').task.invalidate).toHaveBeenCalled();
    await act(async () => { context.findTask('resume').parsing.resolve(documentResult('a.txt')); });
    expect(context.onImportResume).not.toHaveBeenCalled();
  });

  it('does not allow file callbacks retained from another session to start work', () => {
    const context = setup();
    const previousSelect = context.handle.onResumeFilesSelected;
    context.render('session-b');
    act(() => previousSelect([new File(['a'], 'a.txt')]));
    expect(context.findTask('resume').task.startFile).not.toHaveBeenCalled();
    expect(context.findTask('resume', 'session-b').task.startFile).not.toHaveBeenCalled();
  });

  it('ignores empty selections and selections when no session is active', () => {
    const context = setup();
    act(() => context.handle.onResumeFilesSelected([]));
    context.render(null);
    act(() => context.handle.onResumeFilesSelected([new File(['a'], 'a.txt')]));
    expect(context.findTask('resume').task.startFile).not.toHaveBeenCalled();
    expect(context.notify).not.toHaveBeenCalled();
  });

  it('creates a live task after StrictMode effect replay and imports normally', async () => {
    const context = setup(true);
    expect(context.handle.resumeDocumentImport.state.phase).toBe('idle');
    act(() => context.handle.onResumeFilesSelected([new File(['a'], 'a.txt')]));
    await act(async () => { context.findTask('resume').parsing.resolve(documentResult('a.txt')); });
    expect(context.onImportResume).toHaveBeenCalledWith('a.txt 正文', expect.any(Function));
    expect(context.handle.resumeDocumentImport.state.phase).toBe('preview');
  });
});
