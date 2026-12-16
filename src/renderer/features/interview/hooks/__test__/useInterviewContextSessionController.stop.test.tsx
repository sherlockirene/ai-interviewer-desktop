// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUiState } from '../interviewContextSessionState';
import { createSessionUiState } from '../interviewContextSessionState';
import { useInterviewContextSessionController } from '../useInterviewContextSessionController';

const { stopInterviewContextExtractionStream } = vi.hoisted(() => ({
  stopInterviewContextExtractionStream: vi.fn(),
}));

vi.mock(
  'renderer/application/domain/interview/InterviewContextExtractionApplicationService',
  () => ({
    startInterviewContextJobExtractionStream: vi.fn(),
    startInterviewContextResumeExtractionStream: vi.fn(),
    stopInterviewContextExtractionStream,
  })
);

vi.mock('renderer/shared/ai/useAiTaskTelemetryState', () => ({
  useAiTaskTelemetryState: vi.fn().mockReturnValue(null),
}));

let currentUiState: SessionUiState = createSessionUiState();
const updateSessionUiState = vi.fn(
  (_sessionId: string, updater: (current: SessionUiState) => SessionUiState) => {
    currentUiState = updater(currentUiState);
    return currentUiState;
  }
);

vi.mock('../useInterviewContextSessionRegistry', () => ({
  useInterviewContextSessionRegistry: () => ({
    sessionUiStateMap: {
      'session-1': currentUiState,
    },
    contextOverrideMap: {},
    updateSessionUiState,
    applyContextOverride: vi.fn(),
    persistContext: vi.fn().mockResolvedValue(true),
    isCurrentRequest: vi.fn().mockReturnValue(true),
    nextRequestId: vi.fn().mockReturnValue(1),
    getSessionSnapshot: vi.fn().mockReturnValue(null),
  }),
}));

vi.mock('../useInterviewContextSessionEditActions', () => ({
  useInterviewContextSessionEditActions: () => ({
    onDraftResumeTextChange: vi.fn(),
    onDraftJobTextChange: vi.fn(),
    onResumeChange: vi.fn(),
    onJobChange: vi.fn(),
    onStartResumeRawEdit: vi.fn(),
    onStartJobRawEdit: vi.fn(),
    onCancelResumeRawEdit: vi.fn(),
    onCancelJobRawEdit: vi.fn(),
    onStartResumeStructuredEdit: vi.fn(),
    onStartJobStructuredEdit: vi.fn(),
    onCancelResumeStructuredEdit: vi.fn(),
    onCancelJobStructuredEdit: vi.fn(),
    onSaveResumeStructuredEdit: vi.fn(),
    onSaveJobStructuredEdit: vi.fn(),
  }),
}));

type HookHandle = ReturnType<typeof useInterviewContextSessionController>;
let latestHandle: HookHandle | null = null;
let currentSessionMetadata: Record<string, unknown> = {
  interviewContext: {
    resume: { rawText: 'resume raw' },
    jobDescription: { rawText: 'job raw' },
  },
};

const HookHarness = () => {
  latestHandle = useInterviewContextSessionController({
    session: {
      id: 'session-1',
      metadata: currentSessionMetadata,
    } as never,
    onUpdateSession: vi.fn(),
  });
  return null;
};

describe('useInterviewContextSessionController stop extraction', () => {
  beforeEach(() => {
    stopInterviewContextExtractionStream.mockReset();
    updateSessionUiState.mockClear();
    currentUiState = {
      ...createSessionUiState(),
      activeResumeRequestId: 11,
      activeResumeTelemetryGroupId: 'interview-context:resume:session-1:11',
      resumeStatus: 'loading',
    };
    latestHandle = null;
    currentSessionMetadata = {
      interviewContext: {
        resume: { rawText: 'resume raw' },
        jobDescription: { rawText: 'job raw' },
      },
    };
  });

  it('停止后立即退出加载并保留原文，允许重试', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<HookHarness />);
    });

    act(() => {
      latestHandle?.onStopResumeExtract();
    });

    expect(stopInterviewContextExtractionStream).toHaveBeenCalledWith(
      'interview-context-resume:session-1'
    );
    expect(updateSessionUiState).toHaveBeenCalled();
    expect(currentUiState.resumeStatus).toBe('idle');
    expect(currentUiState.activeResumeRequestId).toBeNull();
    expect(currentUiState.resumePerformance).toBeNull();

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('restores persisted extraction telemetry when live telemetry is empty', () => {
    currentUiState = createSessionUiState();
    currentSessionMetadata = {
      interviewContext: {
        resume: {
          rawText: 'resume raw',
          extractedInfo: { name: '林星遥' },
          extractionTokenTelemetry: {
            estimatedInputTokens: 917,
            estimatedOutputTokens: 800,
            actualInputTokens: 917,
            actualOutputTokens: 650,
            source: 'provider_usage',
            provider: {
              id: 'aliyun',
              displayName: '阿里云 DashScope',
            },
          },
          extractionPerformance: {
            totalDurationMs: 1800,
            firstTokenLatencyMs: 500,
            streamDeltaCount: 12,
            streamFallbackOccurred: false,
          },
          extractionModel: 'qwen-plus',
        },
      },
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<HookHarness />);
    });

    expect(latestHandle?.resumeExtractionTokenTelemetry).toMatchObject({
      actualInputTokens: 917,
      actualOutputTokens: 650,
      source: 'provider_usage',
    });
    expect(latestHandle?.resumeExtractionPerformance).toEqual({
      totalDurationMs: 1800,
      firstTokenLatencyMs: 500,
      streamDeltaCount: 12,
      streamFallbackOccurred: false,
    });
    expect(latestHandle?.resumeExtractionModel).toBe('qwen-plus');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
