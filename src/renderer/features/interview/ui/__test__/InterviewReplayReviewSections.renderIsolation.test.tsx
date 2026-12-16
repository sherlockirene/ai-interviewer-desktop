// @vitest-environment jsdom
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { replayReviewRenderCount } = vi.hoisted(() => ({
  replayReviewRenderCount: { value: 0 },
}));

vi.mock('../replayReview/ReplayReviewPanel', () => ({
  ReplayReviewPanel: () => {
    replayReviewRenderCount.value += 1;
    return <div data-testid="replay-review-panel" />;
  },
}));

import {
  InterviewReplayReviewSections,
  type InterviewReplayReviewSectionsProps,
} from '../InterviewReplayReviewSections';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

describe('InterviewReplayReviewSections render isolation', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    replayReviewRenderCount.value = 0;
  });

  it('无关父级更新且音频绑定外层对象重建时跳过复盘子树渲染', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    mountedRoots.push(root);

    // 关键数据结构：复盘区域只依赖两个稳定的音频槽位数组，不依赖外层对象引用。
    const stableAudioBindings = {
      questionSource: [],
      candidateAnswerSource: [],
    } satisfies NonNullable<InterviewReplayReviewSectionsProps['activeCardAudioBindings']>;
    const baseProps = {
      session: null,
      activeCardId: 'card-1',
      activeCardAudioBindings: stableAudioBindings,
      candidateAnswerText: '候选人回答',
      unboundAudioSegments: [],
      sttStatus: 'idle' as const,
      isInterviewerMode: false,
      showReviewPanel: true,
      showCandidateAnswerCard: false,
      showCardReviewCard: true,
      showSessionReviewCard: false,
      showCancelReview: false,
      isSessionReviewGenerating: false,
      sessionReviewOutcome: null,
      sessionReviewElapsedSeconds: 0,
      fallbackReviewProgress: {
        phase: 'generating_session' as const,
        completed: 0,
        total: 0,
      },
      sessionReview: undefined,
      interviewerSessionReview: undefined,
      cardReviewAction: {
        visible: false,
        isGenerating: false,
        onGenerate: () => undefined,
        onCancel: () => undefined,
      },
      sessionReviewAction: {
        visible: false,
        isGenerating: false,
        isCandidateNarrativeError: false,
        canGeneratePrimary: false,
        canGenerateSecondary: false,
        onGenerate: () => undefined,
      },
      onOverlayAction: () => undefined,
      onCloseReviewOutcome: () => undefined,
      onRetryReview: () => undefined,
    } satisfies InterviewReplayReviewSectionsProps;

    const Parent = ({ tick }: { tick: number }) => (
      <div data-unrelated-render={tick}>
        <InterviewReplayReviewSections
          {...baseProps}
          activeCardAudioBindings={{
            questionSource: stableAudioBindings.questionSource,
            candidateAnswerSource: stableAudioBindings.candidateAnswerSource,
          }}
        />
      </div>
    );

    act(() => {
      root.render(<Parent tick={0} />);
    });
    act(() => {
      root.render(<Parent tick={1} />);
    });

    expect(replayReviewRenderCount.value).toBe(1);
  });
});
