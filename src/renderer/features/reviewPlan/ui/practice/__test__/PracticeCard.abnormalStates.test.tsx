// 专注复习异常状态必须原位降级，并保留回答、音频、自评和推进能力。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import type { ComponentProps } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticeCardDisplayModel } from '../../../model/reviewPlanDisplayModels';
import {
  practiceCardContinuousReadyFixture,
  practiceCardReviewGeneratingFixture,
  practiceCardReviewReadyFixture,
} from '../__storybooks__/practiceCardReadyFixtures';
import { PracticeCard } from '../PracticeCard';

const roots: ReturnType<typeof createRoot>[] = [];

const renderCard = (
  /** 当前异常场景使用的完整卡片展示模型。 */ model: PracticeCardDisplayModel,
  /** 覆盖需要观察的恢复动作。 */ overrides: Partial<
    ComponentProps<typeof PracticeCard>
  > & { onRetrySpeechAvailability?: () => void } = {}
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const props = {
    model,
    onAnswerChange: vi.fn(),
    onAudioAction: vi.fn(),
    onRetryAttemptReview: vi.fn(),
    onRetrySpeechAvailability: vi.fn(),
    onRevealReference: vi.fn(),
    onSelectAttempt: vi.fn(),
    onSelectDevice: vi.fn(),
    onSelectRating: vi.fn(),
    onSetGenerateAiReview: vi.fn(),
    onSubmitAndAdvance: vi.fn(),
    onSubmitBufferedAudio: vi.fn(),
    onToggleCapture: vi.fn(),
    ...overrides,
  } as unknown as ComponentProps<typeof PracticeCard>;

  act(() => root.render(<PracticeCard {...props} />));
  return { container, props };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PracticeCard abnormal states', () => {
  it('语音能力不可用时保留手动回答和揭晓，并提供重新检测入口', () => {
    const onRetrySpeechAvailability = vi.fn();
    const model = {
      ...practiceCardContinuousReadyFixture,
      speech: {
        ...practiceCardContinuousReadyFixture.speech,
        availability: 'capability_unavailable',
        captureStatus: 'unavailable',
        statusMessage: '当前语音能力暂不可用于复习，你仍可手动输入回答。',
      },
    } as PracticeCardDisplayModel;
    const { container } = renderCard(model, {
      onRetrySpeechAvailability,
    });

    expect(container.textContent).not.toContain(model.speech.statusMessage);
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-toggle-practice-capture]'
      )?.disabled
    ).toBe(true);
    expect(container.textContent).toContain(
      model.attemptHistory.items[0]!.answerText
    );
    expect(
      container.querySelector('[data-reveal-practice-reference]')
    ).not.toBeNull();

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-retry-practice-speech-availability]'
        )
        ?.click()
    );
    expect(onRetrySpeechAvailability).toHaveBeenCalledTimes(1);
  });

  it('输入设备缺失时显示明确占位和重新检测，不制造可选设备', () => {
    const model = {
      ...practiceCardContinuousReadyFixture,
      speech: {
        ...practiceCardContinuousReadyFixture.speech,
        availability: 'device_missing',
        captureStatus: 'unavailable',
        devices: [],
        statusMessage: '未检测到可用输入设备，请连接麦克风后重新检测。',
      },
    } as PracticeCardDisplayModel;
    const { container } = renderCard(model);

    const deviceSelect = container.querySelector<HTMLSelectElement>(
      '[data-practice-audio-device]'
    );
    expect(deviceSelect?.disabled).toBe(true);
    expect(deviceSelect?.selectedOptions[0]?.textContent).toContain(
      '选择输入设备'
    );
    expect(
      container.querySelector(
        '[data-retry-practice-speech-availability]'
      )
    ).not.toBeNull();
  });

  it('识别失败但音频已保留时允许重试识别或直接揭晓继续', () => {
    const onSubmitBufferedAudio = vi.fn();
    const model = {
      ...practiceCardContinuousReadyFixture,
      speech: {
        ...practiceCardContinuousReadyFixture.speech,
        accumulatedAudio: { durationLabel: '01:18', segmentCount: 2 },
        availability: 'available',
        captureStatus: 'stopped',
        mode: 'buffered_submit',
        recognitionStatus: 'error',
        statusMessage: '文字识别失败，2 段回答音频已保留。',
      },
    } as PracticeCardDisplayModel;
    const { container } = renderCard(model, { onSubmitBufferedAudio });

    expect(container.textContent).not.toContain('文字识别失败');
    expect(container.textContent).not.toContain('音频已保留');
    expect(
      container.querySelector(
        '[data-testid="card-audio-bindings-summary-candidateAnswerSource"]'
      )
    ).not.toBeNull();
    expect(container.textContent).toContain('重试识别');
    expect(
      container.querySelector('[data-reveal-practice-reference]')
    ).not.toBeNull();

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-submit-practice-audio]')
        ?.click()
    );
    expect(onSubmitBufferedAudio).toHaveBeenCalledTimes(1);
  });

  it('AI 复盘失败时原位显示安全错误和重试，同时允许自评推进', () => {
    const onRetryAttemptReview = vi.fn();
    const onSubmitAndAdvance = vi.fn();
    const currentAttempt = practiceCardReviewReadyFixture.attemptHistory.items[0]!;
    const model = {
      ...practiceCardReviewReadyFixture,
      attemptHistory: {
        ...practiceCardReviewReadyFixture.attemptHistory,
        items: [
          {
            ...currentAttempt,
            review: {
              status: 'error',
              error: {
                code: 'provider_error',
                message: '本次 AI 复盘生成失败，不影响保存练习结果。',
                retryable: true,
              },
            },
          },
          ...practiceCardReviewReadyFixture.attemptHistory.items.slice(1),
        ],
      },
    } as PracticeCardDisplayModel;
    const { container } = renderCard(model, {
      onRetryAttemptReview,
      onSubmitAndAdvance,
    });

    expect(container.textContent).toContain('本次 AI 复盘生成失败');
    expect(container.textContent).toContain(
      '重新生成后，可获得更完整的复盘记录和成长分析'
    );
    expect(container.textContent).toContain('重新生成 AI 复盘');
    expect(container.textContent).toContain('也可以仅按自评继续');
    expect(
      container.querySelector<HTMLButtonElement>('[data-submit-practice]')
        ?.disabled
    ).toBe(false);

    const retryButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.includes('重新生成 AI 复盘')
    );
    act(() => retryButton?.click());
    expect(onRetryAttemptReview).toHaveBeenCalledWith(currentAttempt.id);
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-submit-practice]')
        ?.click()
    );
    expect(onSubmitAndAdvance).toHaveBeenCalledTimes(1);
  });

  it('AI 复盘生成期间允许先自评，但禁止保存并解释等待原因', () => {
    const onSubmitAndAdvance = vi.fn();
    const onSelectRating = vi.fn();
    const model = {
      ...practiceCardReviewGeneratingFixture,
      rating: {
        ...practiceCardReviewGeneratingFixture.rating,
        canSubmit: true,
        selectedRating: 'good',
      },
    } as PracticeCardDisplayModel;
    const { container } = renderCard(model, { onSubmitAndAdvance, onSelectRating });

    expect(container.textContent).toContain('这道题复习得怎么样？');
    expect(container.textContent).toContain(
      'AI 复盘正在生成，请耐心等待；完成后即可保存并进入下一张。'
    );
    expect(
      container
        .querySelector('[data-practice-rating="good"]')
        ?.getAttribute('aria-pressed')
    ).toBe('true');
    act(() => container.querySelector<HTMLButtonElement>('[data-practice-rating="hard"]')?.click());
    expect(onSelectRating).toHaveBeenCalledWith('hard');
    const submitButton = container.querySelector<HTMLButtonElement>(
      '[data-submit-practice]'
    );
    expect(submitButton?.disabled).toBe(true);
    act(() => submitButton?.click());
    expect(onSubmitAndAdvance).not.toHaveBeenCalled();
  });

  it('AI 复盘生成期间显示取消而不是重新生成，并调用取消动作', () => {
    const onCancelAttemptReview = vi.fn();
    const currentAttempt = practiceCardReviewGeneratingFixture.attemptHistory.items[0]!;
    const { container } = renderCard(practiceCardReviewGeneratingFixture, {
      onCancelAttemptReview,
    });

    expect(container.textContent).toContain('取消 AI 复盘');
    expect(container.textContent).not.toContain('重新生成 AI 复盘');

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-cancel-practice-review]')
        ?.click()
    );
    expect(onCancelAttemptReview).toHaveBeenCalledWith(currentAttempt.id);
  });

  it('实时面试 STT 占用时只锁定复习录音，不打断实时会话', () => {
    const onToggleCapture = vi.fn();
    const model = {
      ...practiceCardContinuousReadyFixture,
      speech: {
        ...practiceCardContinuousReadyFixture.speech,
        availability: 'realtime_stt_active',
        captureStatus: 'unavailable',
        statusMessage:
          '实时面试语音转写正在运行；为避免打断面试，暂不能开始复习录音。',
      },
    } as PracticeCardDisplayModel;
    const { container } = renderCard(model, { onToggleCapture });

    expect(container.textContent).not.toContain('为避免打断面试');
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-toggle-practice-capture]'
      )?.disabled
    ).toBe(true);
    expect(container.textContent).not.toContain('停止实时转写并重试');
    expect(onToggleCapture).not.toHaveBeenCalled();
  });
});
