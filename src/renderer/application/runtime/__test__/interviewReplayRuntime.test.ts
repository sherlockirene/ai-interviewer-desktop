// Unit tests for replay runtime singleton wiring.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const serviceInstances: MockInterviewReplayService[] = [];
const replayViewState = {
  selectedSession: null as
    | {
        metadata?: Record<string, unknown>;
      }
    | null,
};

class MockInterviewReplayService {
  public readonly config;
  constructor(config: Record<string, unknown>) {
    this.config = config;
    serviceInstances.push(this);
  }
  public getViewState() {
    return replayViewState;
  }
}

vi.mock(
  'renderer/application/domain/replay/core/facade/InterviewReplayService',
  () => ({
    InterviewReplayService: MockInterviewReplayService,
  })
);

describe('getInterviewReplayRuntime', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    serviceInstances.length = 0;
    replayViewState.selectedSession = null;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewReplayRuntime'
    );
    module.resetInterviewReplayRuntimeForStories();
  });

  it('Story 重置后会创建新的回放运行时实例', async () => {
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewReplayRuntime'
    );
    const first = module.getInterviewReplayRuntime();
    module.resetInterviewReplayRuntimeForStories();
    const second = module.getInterviewReplayRuntime();

    expect(second).not.toBe(first);
    expect(serviceInstances).toHaveLength(2);
  });

  it('ignores session promptContext when only raw context is available', async () => {
      const module = await import(
        'renderer/application/runtime/bootstrap/interviewReplayRuntime'
      );
      replayViewState.selectedSession = {
        metadata: {
          interviewContext: {
            resume: { rawText: '旧会话简历内容' },
            jobDescription: { rawText: '旧会话岗位内容' },
            promptContext: '旧会话级模型上下文',
          },
        },
      };

      const runtime = module.getInterviewReplayRuntime();
      const service = runtime.service as unknown as MockInterviewReplayService;
      const getInterviewContext = service.config.ai as {
        getInterviewContext?: () => {
          enabled: boolean;
          promptContext?: string;
        };
      };

      expect(getInterviewContext.getInterviewContext).toBeTypeOf('function');
      expect(getInterviewContext.getInterviewContext?.()).toEqual({
        enabled: true,
        promptContext:
          '候选人简历原文：\n旧会话简历内容\n\n目标岗位原文：\n旧会话岗位内容',
      });
      expect(service.config.boundAudioTranscription).toEqual(
        expect.objectContaining({
          sttFacade: expect.any(Object),
          getSttStatus: expect.any(Function),
          getRoute: expect.any(Function),
          getListenConfig: expect.any(Function),
        })
      );
    },
    30_000
  );

  it('ignores persisted side contextPrompt when side structure is absent', async () => {
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewReplayRuntime'
    );
    replayViewState.selectedSession = {
      metadata: {
        interviewContext: {
          resume: {
            rawText: '候选人简历原文',
            contextPrompt: '候选人具备五年 C++ 服务端经验。',
          },
          jobDescription: {
            rawText: '岗位描述原文',
            contextPrompt: '岗位要求高并发系统设计能力。',
          },
        },
      },
    };

    const runtime = module.getInterviewReplayRuntime();
    const service = runtime.service as unknown as MockInterviewReplayService;
    const aiRuntime = service.config.ai as {
      getInterviewContext?: () => {
        enabled: boolean;
        promptContext?: string;
      };
    };

    expect(aiRuntime.getInterviewContext?.()).toEqual({
      enabled: true,
      promptContext:
        '候选人简历原文：\n候选人简历原文\n\n目标岗位原文：\n岗位描述原文',
    });
  });

  it('rebuilds prompt context from legacy raw interview context', async () => {
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewReplayRuntime'
    );
    replayViewState.selectedSession = {
      metadata: {
        interviewContext: {
          resume: { rawText: '旧会话简历内容' },
          jobDescription: { rawText: '旧会话岗位内容' },
        },
      },
    };

    const runtime = module.getInterviewReplayRuntime();
    const service = runtime.service as unknown as MockInterviewReplayService;
    const aiRuntime = service.config.ai as {
      getInterviewContext?: () => {
        enabled: boolean;
        promptContext?: string;
      };
    };

    expect(aiRuntime.getInterviewContext?.()).toEqual({
      enabled: true,
      promptContext:
        '候选人简历原文：\n旧会话简历内容\n\n目标岗位原文：\n旧会话岗位内容',
    });
  });
});
