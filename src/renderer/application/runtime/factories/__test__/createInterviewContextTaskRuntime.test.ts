// Unit tests for interview-context extraction provider exports.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const streamAiTask = vi.fn();
const cancelAiTask = vi.fn();
const createRuntimeInterviewFacade = vi.fn();
const getWindowLogger = vi.fn();
const getAiRequestTimeoutMsSnapshot = vi.fn();

vi.mock('renderer/application/runtime/factories/runtimeHelpers', () => ({
  createRuntimeInterviewFacade: () => createRuntimeInterviewFacade(),
  getWindowLogger: () => getWindowLogger(),
}));

vi.mock('renderer/application/runtime/snapshots/settingsSnapshot', () => ({
  getAiRequestTimeoutMsSnapshot: () => getAiRequestTimeoutMsSnapshot(),
}));

describe('createInterviewContextTaskRuntime', () => {
  beforeEach(() => {
    streamAiTask.mockReset();
    cancelAiTask.mockReset();
    createRuntimeInterviewFacade.mockReset();
    getWindowLogger.mockReset();
    getAiRequestTimeoutMsSnapshot.mockReset();

    createRuntimeInterviewFacade.mockReturnValue({
      aiFacade: {
        streamAiTask,
        cancelAiTask,
      },
    });
    getWindowLogger.mockReturnValue({
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    });
    getAiRequestTimeoutMsSnapshot.mockReturnValue(10000);
  });

  it('does not expose direct waiting transport helpers', async () => {
    const module = await import(
      'renderer/application/runtime/factories/createInterviewContextTaskRuntime'
    );

    expect(module).not.toHaveProperty('extractResumeWithActiveProvider');
    expect(module).not.toHaveProperty(
      'extractJobDescriptionWithActiveProvider'
    );
  });

  it('只创建上下文业务适配器，不再暴露旧 TaskRunner 工厂', async () => {
    const module = await import(
      'renderer/application/runtime/factories/createInterviewContextTaskRuntime'
    );
    createRuntimeInterviewFacade.mockReturnValue({
      aiFacade: { streamAiTask, cancelAiTask },
    });

    const adapter = module.createInterviewContextTaskAdapter();

    expect(adapter).toEqual(
      expect.objectContaining({
        executeWaitTaskWithDelivery: expect.any(Function),
        executeWaitTask: expect.any(Function),
        executeStreamTask: expect.any(Function),
      })
    );
    expect(module).not.toHaveProperty('createExtractionTaskRunner');
    expect(createRuntimeInterviewFacade).toHaveBeenCalledOnce();
  });

  it('cancels extraction with the provided scope key', async () => {
    const module = await import(
      'renderer/application/runtime/factories/createInterviewContextTaskRuntime'
    );

    module.cancelInterviewContextTask('interview-context-resume:s1');

    expect(cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: 'interview-context-resume:s1' }
    );
  });
});
