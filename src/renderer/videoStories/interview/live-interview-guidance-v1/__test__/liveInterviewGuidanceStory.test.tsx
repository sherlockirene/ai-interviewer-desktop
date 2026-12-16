// E04 独立 Story 验收：阶段、Baseline 与 Interactive 必须来自本集自己的入口。
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent } from '@testing-library/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { LiveInterviewGuidanceBaseline } from '../LiveInterviewGuidanceBaseline';
import { LiveInterviewGuidanceInteractive } from '../LiveInterviewGuidanceInteractive';
import { LIVE_INTERVIEW_GUIDANCE_QUESTIONS } from '../liveInterviewGuidanceContent';
import { LIVE_INTERVIEW_GUIDANCE_STAGES } from '../liveInterviewGuidanceStages';
import {
  buildLiveInterviewGuidanceState,
  buildLiveInterviewGuidanceViewState,
} from '../liveInterviewGuidanceFixtures';

const roots: Root[] = [];

const mount = (node: React.ReactNode): HTMLElement => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(node));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('E04 live interview guidance story', () => {
  it('declares its own continuous interview sequence', () => {
    expect(LIVE_INTERVIEW_GUIDANCE_STAGES).toEqual([
      'pain-flash-1',
      'pain-flash-2',
      'pain-flash-3',
      'pain-flash-4',
      'q1-editor-close',
      'q1-active',
      'q2-editor-close',
      'q2-active',
      'q3-editor-close',
      'q3-active',
      'dock-review-q1',
      'dock-review-q2',
      'dock-review-q3',
      'dock-select-q2',
      'preflight-devices',
      'replay-evidence',
    ]);
    for (const stage of LIVE_INTERVIEW_GUIDANCE_STAGES) {
      expect(stage).not.toContain('hover-q');
    }
  });

  it('renders every E04 baseline state from its own Story entry', () => {
    for (const stage of LIVE_INTERVIEW_GUIDANCE_STAGES) {
      expect(() => mount(<LiveInterviewGuidanceBaseline stage={stage} />)).not.toThrow();
    }
  });

  it('renders each formal pain-flash stage instead of a preview product card', () => {
    for (const stage of [
      'pain-flash-1',
      'pain-flash-2',
      'pain-flash-3',
      'pain-flash-4',
    ] as const) {
      const container = mount(<LiveInterviewGuidanceBaseline stage={stage} />);
      expect(container.querySelector('[data-testid="e04-pain-flash"]')).not.toBeNull();
      expect(container.querySelector(`[data-pain-flash-cue-id="${stage}"]`)).not.toBeNull();
    }
  });

  it('renders an E04-only interactive stage bar', () => {
    const container = mount(<LiveInterviewGuidanceInteractive />);
    const stageBar = container.querySelector(
      '[aria-label="实时面试叙事阶段"]'
    );
    expect(stageBar).not.toBeNull();
    expect(stageBar?.querySelectorAll('button')).toHaveLength(
      LIVE_INTERVIEW_GUIDANCE_STAGES.length
    );
    expect(stageBar?.textContent).toContain('痛点快闪');
    expect(stageBar?.textContent).toContain('回看问题');
    expect(stageBar?.textContent).not.toContain('Dock');
  });

  it('shows each review marker tooltip from the real DockTimeline preview', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const tooltipTexts: string[] = [];

    try {
      for (const [stage, markerIndex, questionId] of [
        ['dock-review-q1', 0, 'q1'],
        ['dock-review-q2', 1, 'q2'],
        ['dock-review-q3', 2, 'q3'],
      ] as const) {
        act(() => {
          root.render(<LiveInterviewGuidanceBaseline stage={stage} />);
        });

        const scroll = container.querySelector<HTMLElement>(
          '[data-testid="dock-timeline-scroll"]'
        );
        const content = scroll?.firstElementChild;
        const marker = container.querySelector<HTMLElement>(
          `[data-testid="dock-timeline-marker-${markerIndex}"]`
        );
        if (!(scroll && content instanceof HTMLElement && marker)) {
          throw new Error(`review marker ${markerIndex} not found`);
        }

        const timelineRect = {
          left: 0,
          right: 300,
          top: 0,
          bottom: 40,
          width: 300,
          height: 40,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
        vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue(
          timelineRect
        );
        vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(
          timelineRect
        );

        act(() => {
          fireEvent.mouseMove(marker, {
            clientX: 130 + markerIndex * 20,
            clientY: 20,
          });
        });

        const tooltip = document.querySelector<HTMLElement>(
          '[data-testid="dock-timeline-tooltip"]'
        );
        const tooltipText = tooltip?.textContent ?? '';
        expect(tooltipText).toContain(
          LIVE_INTERVIEW_GUIDANCE_QUESTIONS[questionId]
        );
        tooltipTexts.push(tooltipText);
      }
    } finally {
      act(() => root.unmount());
      container.remove();
    }

    expect(new Set(tooltipTexts).size).toBe(3);
  });

  it('keeps the approved question copy in the E04 Story data', async () => {
    const {
      LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS,
      LIVE_INTERVIEW_GUIDANCE_QUESTIONS,
      audioBindingsFor,
    } = await import(
      '../liveInterviewGuidanceContent'
    );
    expect(LIVE_INTERVIEW_GUIDANCE_QUESTIONS).toEqual({
      q1: '大促时缓存还有 1 件，数据库已经是 0，怎么避免超卖？',
      q2: '如果扣减成功，但订单创建超时，重试时怎样避免重复扣减？',
      q3: '如果最终一致性出现延迟，用户看到的库存该怎么处理？',
    });
    expect(LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS).toEqual({
      q1: '好的，我想想。库存先在数据库扣，缓存只读；还要预扣和补偿……',
      q2: '我想想，先查结果；成功的话就不能再扣，还要保证请求幂等……',
      q3: '我会标记同步中，下单查库，超时暂停并告警。',
    });
    for (const questionId of ['q1', 'q2', 'q3'] as const) {
      expect(audioBindingsFor(questionId).candidateAnswerSource[0]?.transcription?.text).toBe(
        LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS[questionId]
      );
    }
  });

  it('keeps the empty first-question state in standard mode and the teleprompter through Q3', () => {
    const beforeSwitch = mount(
      <LiveInterviewGuidanceBaseline stage="q1-editor-close" />
    );
    expect(
      beforeSwitch.querySelector('[data-testid="view-mode-standard-btn"]')
    ).toBeNull();

    const afterSwitch = mount(
      <LiveInterviewGuidanceBaseline stage="q1-active" />
    );
    expect(
      afterSwitch.querySelector('[data-testid="view-mode-teleprompter-btn"]')
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      afterSwitch.querySelector('[data-testid="teleprompter-scroll"]')
    ).not.toBeNull();

    for (const stage of [
      'q2-editor-close',
      'q2-active',
      'q3-editor-close',
      'q3-active',
      'dock-review-q1',
      'dock-review-q2',
      'dock-review-q3',
      'dock-select-q2',
    ] as const) {
      const container = mount(<LiveInterviewGuidanceBaseline stage={stage} />);
      expect(
        container.querySelector('[data-testid="view-mode-teleprompter-btn"]')
      ).toHaveAttribute('aria-pressed', 'true');
      expect(
        container.querySelector('[data-testid="teleprompter-scroll"]')
      ).not.toBeNull();
    }

    expect(useSettingsStore.getState().teleprompterSettings.autoScroll).toBe(
      true
    );
  });

  it.each([
    [
      'q1-editor-close',
      '大促时缓存还有 1 件，数据库已经是 0，怎么避免超卖？',
    ],
    [
      'q2-editor-close',
      '如果扣减成功，但订单创建超时，重试时怎样避免重复扣减？',
    ],
    [
      'q3-editor-close',
      '如果最终一致性出现延迟，用户看到的库存该怎么处理？',
    ],
  ] as const)('moves %s from draft to pending only when complete', (stage, question) => {
    const partial = buildLiveInterviewGuidanceViewState(stage, {
      transcriptFraction: 0.45,
    });
    expect(partial.pendingQuestion).toBeUndefined();
    expect(partial.stt.partialText).toBeTruthy();
    expect(partial.stt.finalText).toBeUndefined();
    expect(
      partial.cards?.all.some(card => card.cardId.endsWith(stage.slice(0, 2)))
    ).toBe(false);

    const complete = buildLiveInterviewGuidanceViewState(stage, {
      transcriptFraction: 1,
    });
    expect(complete.pendingQuestion?.text).toBe(question);
    expect(complete.stt.partialText).toBeUndefined();
    expect(complete.stt.finalText).toBe(complete.pendingQuestion?.text);
    expect(
      complete.cards?.all.some(card => card.cardId.endsWith(stage.slice(0, 2)))
    ).toBe(false);

    const sent = buildLiveInterviewGuidanceViewState(
      stage.replace('editor-close', 'active') as
        | 'q1-active'
        | 'q2-active'
        | 'q3-active',
      { answerFraction: 0.35 }
    );
    expect(sent.cards?.all.at(-1)?.answerStatus).toBe('partial');
  });

  it('keeps Story preflight before the first device click by default', () => {
    const beforeClick = buildLiveInterviewGuidanceState('preflight-devices');
    expect(beforeClick.remoteDeviceId).toBe('macbook-mic');
    expect(beforeClick.localEnabled).toBe(false);
    expect(beforeClick.localDeviceId).toBeNull();
    expect(beforeClick.remoteSelectOpen).toBe(true);
    expect(beforeClick.localPanelOpen).toBe(false);

    const afterRemote = buildLiveInterviewGuidanceState('preflight-devices', {
      remoteDeviceId: 'blackhole-2ch',
      remoteSelectOpen: false,
      localEnabled: false,
      localDeviceId: null,
    });
    expect(afterRemote.remoteDeviceId).toBe('blackhole-2ch');
    expect(afterRemote.localEnabled).toBe(false);

    const afterLocal = buildLiveInterviewGuidanceState('preflight-devices', {
      remoteDeviceId: 'blackhole-2ch',
      remoteSelectOpen: false,
      localEnabled: true,
      localDeviceId: 'airpods-pro',
      localPanelOpen: true,
    });
    expect(afterLocal.localEnabled).toBe(true);
    expect(afterLocal.localDeviceId).toBe('airpods-pro');
  });

  it('keeps the completed Q3 card visible during the settings stage', () => {
    const preflight = buildLiveInterviewGuidanceViewState('preflight-devices');
    expect(preflight.cards?.all.map(card => card.cardId)).toEqual([
      'e04-story-q1',
      'e04-story-q2',
      'e04-story-q3',
    ]);
    expect(preflight.cards?.activeCardId).toBe('e04-story-q3');
    expect(preflight.cards?.all[2]?.answerStatus).toBe('done');
    expect(preflight.ai.status).toBe('completed');
  });
});
