// @vitest-environment jsdom
// 中文：真实会话控制器将文件结果保存为可编辑原稿，运行时 IO 用确定替身。
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDocumentImportTask } from 'renderer/application/domain/documents/DocumentImportTask';
import type { DocumentImportDependencies, DocumentImportFileTask } from 'renderer/application/domain/documents/documentImportTypes';
import type { DocumentExtraction } from 'shared/documents/types';
import type { InterviewContext } from 'shared/interview-context/types';
import type { InterviewSession, InterviewSessionUpdate } from 'shared/interview-replay/types';
import { useInterviewContextSessionController } from '../useInterviewContextSessionController';

const runtimeBoundary = vi.hoisted(() => ({ create: vi.fn(), notify: vi.fn(), resumeAi: vi.fn(), jobAi: vi.fn(), stop: vi.fn() }));
vi.mock('renderer/application/runtime/bootstrap/documentImportRuntime', () => ({
  createDocumentImportRuntime: runtimeBoundary.create,
  notifyDocumentImport: runtimeBoundary.notify,
}));
vi.mock('renderer/application/domain/interview/InterviewContextExtractionApplicationService', () => ({
  startInterviewContextResumeExtractionStream: runtimeBoundary.resumeAi,
  startInterviewContextJobExtractionStream: runtimeBoundary.jobAi,
  stopInterviewContextExtractionStream: runtimeBoundary.stop,
  reportInterviewContextExtractionFailure: vi.fn(),
}));

/** 中文：构造业务已保存的结构化资料；文件导入不自动重建它们。 */
const session = (id = 'session-a'): InterviewSession => ({
  id, title: '固定面试标题', description: '', interviewer: '', startedAt: 1,
  endedAt: null, tags: [],
  metadata: {
    unrelated: '保留元数据',
    interviewContext: {
      resume: { rawText: '旧简历原稿', extractedInfo: { name: '候选人' }, generatedTitle: '旧简历标题' },
      jobDescription: { rawText: '旧岗位原稿', extractedInfo: { title: '工程师' } },
      promptContext: '既有结构化上下文',
    },
  },
});

/** 中文：不含外部服务的规范化文档。 */
const parsed = (text: string): DocumentExtraction => ({
  id: text, text,
  source: { name: 'document.txt', mimeType: 'text/plain', format: 'txt', byteLength: 1 },
  pages: [{ pageNumber: 1, text, status: 'text', method: 'text', blocks: [] }],
  completeness: 'complete', warnings: [],
});

/** 中文：解析任务由用例控制完成，确定重现迟到写回。 */
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
};

const tasks: Array<{
  /** 中文：运行时创建的真实 Application 任务。 */
  task: DocumentImportFileTask;
  /** 中文：尚未交付的解析结果。 */
  parsing: ReturnType<typeof deferred<DocumentExtraction>>;
}> = [];

afterEach(() => cleanup());

beforeEach(() => {
  tasks.splice(0);
  vi.clearAllMocks();
  runtimeBoundary.create.mockImplementation((options: Pick<DocumentImportDependencies, 'onReady'>) => {
    const parsing = deferred<DocumentExtraction>();
    const task = createDocumentImportTask({
      ...options,
      createParser: () => ({ parse: () => parsing.promise, renderPage: vi.fn(), dispose: vi.fn() }),
      getOcrRoute: () => null, recognize: vi.fn(), notify: runtimeBoundary.notify,
    });
    const fileTask = {
      ...task,
      startFile: (file: File) => task.start({ name: file.name, mimeType: file.type, bytes: new Uint8Array([1]) }),
    };
    tasks.push({ task: fileTask, parsing });
    return fileTask;
  });
});

/** 中文：真实 registry、编辑动作与导入 hook 共用一个控制器实例。 */
const setup = (update?: (sessionId: string, patch: InterviewSessionUpdate) => Promise<void>) => {
  const onUpdateSessionById = vi.fn(update ?? (async () => undefined));
  const hook = renderHook(({ selected }: { selected: InterviewSession }) => useInterviewContextSessionController({
    session: selected, onUpdateSession: vi.fn(), onUpdateSessionById,
  }), { initialProps: { selected: session() } });
  return { ...hook, onUpdateSessionById };
};

/** 中文：必须先证明正式控制器已导出入口，缺少接线时产生可读断言红灯。 */
const selectResume = (controller: ReturnType<typeof useInterviewContextSessionController>) => {
  expect(controller).toHaveProperty('onResumeFilesSelected', expect.any(Function));
  controller.onResumeFilesSelected([new File(['resume'], 'resume.txt', { type: 'text/plain' })]);
};

describe('session controller document import binding', () => {
  it.each([
    ['简历', 'onSubmitResumeExtract', 'resumeAi', 'resumeStatus'],
    ['岗位', 'onSubmitJobExtract', 'jobAi', 'jobStatus'],
  ] as const)('%s提取先登记请求再实际启动 AI', async (_label, action, stream, status) => {
    const { result, onUpdateSessionById } = setup();
    await act(async () => { await result.current[action](); });
    expect(result.current[status]).toBe('loading');
    expect(onUpdateSessionById).toHaveBeenCalledOnce();
    expect(runtimeBoundary[stream]).toHaveBeenCalledOnce();
  });

  it('停止后可重新提取且旧请求结果不覆盖新请求', async () => {
    const { result } = setup();
    await act(async () => { await result.current.onSubmitResumeExtract(); });
    const first = runtimeBoundary.resumeAi.mock.calls[0]?.[0];
    expect(first).toBeDefined();
    act(() => { result.current.onStopResumeExtract(); });
    expect(runtimeBoundary.stop).toHaveBeenCalledWith('interview-context-resume:session-a');
    expect(result.current.resumeStatus).not.toBe('loading');
    await act(async () => { await result.current.onSubmitResumeExtract(); });
    expect(runtimeBoundary.resumeAi).toHaveBeenCalledTimes(2);
    await act(async () => { await first.onDone({ extractedInfo: { name: '旧结果' } }); });
    expect(result.current.resumeStatus).toBe('loading');
    expect(result.current.resume?.extractedInfo?.name).not.toBe('旧结果');
  });
  it('模拟会话导入资料后重开控制器时恢复原文并保留来源与难度', async () => {
    let saved: InterviewSession = { ...session(), metadata: { ...session().metadata, kind: 'mock', mockDifficulty: 'challenge' } };
    const onUpdateSessionById = vi.fn(async (_id: string, patch: InterviewSessionUpdate) => { saved = { ...saved, ...patch }; });
    const first = renderHook(() => useInterviewContextSessionController({ session: saved, onUpdateSession: vi.fn(), onUpdateSessionById }));
    act(() => selectResume(first.result.current));
    await act(async () => { tasks[0].parsing.resolve(parsed('模拟面试的新简历')); });
    expect(saved.metadata).toMatchObject({ kind: 'mock', mockDifficulty: 'challenge' });
    first.unmount();
    const reopened = renderHook(() => useInterviewContextSessionController({ session: saved, onUpdateSession: vi.fn(), onUpdateSessionById }));
    expect(reopened.result.current.resume?.rawText).toBe('模拟面试的新简历');
    expect(reopened.result.current.jobDescription?.rawText).toBe('旧岗位原稿');
  });

  it('persists imported text as an editable draft while preserving structured results', async () => {
    const { result, onUpdateSessionById } = setup();
    act(() => selectResume(result.current));
    await act(async () => { tasks[0].parsing.resolve(parsed('新简历正文')); });

    expect(onUpdateSessionById).toHaveBeenCalledOnce();
    const [target, patch] = onUpdateSessionById.mock.calls[0];
    expect(target).toBe('session-a');
    expect(patch.metadata?.unrelated).toBe('保留元数据');
    const context = patch.metadata?.interviewContext as InterviewContext;
    expect(context.resume).toMatchObject({ rawText: '新简历正文', extractedInfo: { name: '候选人' }, generatedTitle: '旧简历标题' });
    expect(context.jobDescription?.rawText).toBe('旧岗位原稿');
    expect(result.current.draftResumeText).toBe('新简历正文');
    expect(result.current.isResumeRawEditing).toBe(true);
    expect(runtimeBoundary.resumeAi).not.toHaveBeenCalled();
    expect(runtimeBoundary.jobAi).not.toHaveBeenCalled();
  });

  it('keeps manual resume edits when an earlier file finishes late', async () => {
    const { result, onUpdateSessionById } = setup();
    act(() => selectResume(result.current));
    act(() => result.current.onDraftResumeTextChange('用户手工修改'));
    await act(async () => { tasks[0].parsing.resolve(parsed('迟到文件正文')); });
    expect(result.current.draftResumeText).toBe('用户手工修改');
    expect(onUpdateSessionById).not.toHaveBeenCalled();
  });

  it('cancels a pending import when raw editing is cancelled', async () => {
    const { result, onUpdateSessionById } = setup();
    act(() => { result.current.onStartResumeRawEdit(); selectResume(result.current); });
    act(() => result.current.onCancelResumeRawEdit());
    await act(async () => { tasks[0].parsing.resolve(parsed('迟到文件正文')); });
    expect(result.current.draftResumeText).toBe('旧简历原稿');
    expect(result.current.isResumeRawEditing).toBe(false);
    expect(onUpdateSessionById).not.toHaveBeenCalled();
  });

  it('invalidates only the edited slot and still commits the other slot', async () => {
    const { result, onUpdateSessionById } = setup();
    act(() => {
      selectResume(result.current);
      expect(result.current).toHaveProperty('onJobFilesSelected', expect.any(Function));
      result.current.onJobFilesSelected([new File(['job'], 'job.txt')]);
      result.current.onDraftResumeTextChange('独立编辑的简历');
    });
    await act(async () => {
      tasks[0].parsing.resolve(parsed('迟到简历'));
      tasks[1].parsing.resolve(parsed('新岗位正文'));
    });
    expect(result.current.draftResumeText).toBe('独立编辑的简历');
    expect(result.current.draftJobText).toBe('新岗位正文');
    expect(onUpdateSessionById).toHaveBeenCalledOnce();
  });

  it('drops a previous session result before it begins persistence', async () => {
    const { result, rerender, onUpdateSessionById } = setup();
    act(() => selectResume(result.current));
    rerender({ selected: session('session-b') });
    await act(async () => { tasks[0].parsing.resolve(parsed('上一会话文件')); });
    expect(result.current.draftResumeText).toBe('旧简历原稿');
    expect(onUpdateSessionById).not.toHaveBeenCalled();
  });

  it('preserves both imported raw texts when both slots finish together', async () => {
    const { result, onUpdateSessionById } = setup();
    act(() => {
      selectResume(result.current);
      result.current.onJobFilesSelected([new File(['job'], 'job.txt')]);
    });
    await act(async () => {
      tasks[0].parsing.resolve(parsed('同时完成的简历'));
      tasks[1].parsing.resolve(parsed('同时完成的岗位'));
    });
    const lastPatch = onUpdateSessionById.mock.calls.at(-1)?.[1];
    const context = lastPatch?.metadata?.interviewContext as InterviewContext;
    expect(context.resume?.rawText).toBe('同时完成的简历');
    expect(context.jobDescription?.rawText).toBe('同时完成的岗位');
    expect(result.current.draftResumeText).toBe('同时完成的简历');
    expect(result.current.draftJobText).toBe('同时完成的岗位');
  });

  it('does not overwrite a manual draft after an already dispatched save resolves', async () => {
    const saving = deferred<void>();
    const { result, onUpdateSessionById } = setup(async () => saving.promise);
    act(() => selectResume(result.current));
    await act(async () => { tasks[0].parsing.resolve(parsed('准备保存的文件')); });
    expect(onUpdateSessionById).toHaveBeenCalledOnce();
    act(() => result.current.onDraftResumeTextChange('保存期间手工编辑'));
    await act(async () => { saving.resolve(); });
    expect(result.current.draftResumeText).toBe('保存期间手工编辑');
    // 中文：这里只证明 await 后不覆盖 UI，不能声称撤回已经派发的磁盘写入。
    expect(result.current.resume?.rawText).toBe('旧简历原稿');
  });
});
