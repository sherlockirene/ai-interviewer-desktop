// 专注复习卡正常态的单卡、语音、自评与推进交互测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import i18n from 'i18n';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticeCardDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { practiceCardContinuousReadyFixture } from '../__storybooks__/practiceCardReadyFixtures';
import { PracticeCard } from '../PracticeCard';

const hiddenModel = practiceCardContinuousReadyFixture;

const roots: ReturnType<typeof createRoot>[] = [];

const renderCard = (
  model: PracticeCardDisplayModel = hiddenModel,
  overrides?: Partial<React.ComponentProps<typeof PracticeCard>>
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const props: React.ComponentProps<typeof PracticeCard> = {
    model,
    onAnswerChange: vi.fn(),
    onAudioAction: vi.fn(),
    onRetrySpeechAvailability: vi.fn(),
    onRetryAttemptReview: vi.fn(),
    onRevealReference: vi.fn(),
    onSelectAttempt: vi.fn(),
    onSelectDevice: vi.fn(),
    onSelectRating: vi.fn(),
    onSetGenerateAiReview: vi.fn(),
    onSubmitAndAdvance: vi.fn(),
    onSubmitBufferedAudio: vi.fn(),
    onToggleCapture: vi.fn(),
    ...overrides,
  };
  act(() => root.render(<PracticeCard {...props} />));
  return { container, props };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PracticeCard', () => {
  it('实时语音草稿在回答编辑区内显示且不写入正文', () => {
    const { container } = renderCard({
      ...hiddenModel,
      speech: { ...hiddenModel.speech, partialTranscript: '语音临时草稿' },
    });
    const editor = container.querySelector('[data-candidate-answer-editor]');
    const input = editor?.querySelector('[data-candidate-answer-input]');
    expect(editor?.querySelector('[data-practice-partial-transcript]')?.textContent).toBe('语音临时草稿');
    expect(input?.firstChild?.textContent).not.toContain('语音临时草稿');
    expect(container.querySelector('[data-practice-speech-controls]')?.textContent).not.toContain('语音临时草稿');
  });

  it('答题态保持完整页面卡片布局，回答表面与揭晓操作位于同一内容列', () => {
    const { container } = renderCard();
    const layout = container.querySelector(
      '[data-practice-answer-layout="answering"]'
    );

    expect(layout).not.toBeNull();
    expect(
      layout?.querySelector('[data-question-area-surface="qa-card"]')
    ).not.toBeNull();
    expect(
      layout?.querySelector('[data-candidate-answer-surface]')
    ).not.toBeNull();
    expect(
      layout?.querySelector('[data-practice-reveal-controls]')
    ).not.toBeNull();
  });

  it('作为 Growth 子部件只展示问题、实际回答及生产音频证据', () => {
    const { container } = renderCard();

    expect(container.querySelectorAll('[data-practice-card]')).toHaveLength(1);
    expect(
      container
        .querySelector('[data-practice-card]')
        ?.getAttribute('data-practice-reference-visibility')
    ).toBe('hidden');
    expect(
      container
        .querySelector('[data-candidate-answer-input]')
        ?.getAttribute('data-placeholder')
    ).toBe('输入回答，或开始语音作答');
    expect(
      container.querySelector('[data-candidate-answer-input]')?.getAttribute('aria-label')
    ).toBe('你的回答');
    expect(container.textContent).not.toContain(hiddenModel.card.sourceLabel);
    expect(container.textContent).not.toContain('暂停复习');
    expect(container.textContent).toContain(hiddenModel.card.questionText);
    expect(container.textContent).toContain(
      hiddenModel.attemptHistory.items[0]!.answerText
    );
    expect(
      container.querySelector(
        '[data-testid="card-audio-bindings-summary-questionSource"]'
      )
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[data-testid="card-audio-bindings-summary-candidateAnswerSource"]'
      )
    ).not.toBeNull();
    expect(container.querySelector('[data-testid="card-audio-bindings-summary-candidateAnswerSource"] button[aria-expanded]')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('英文界面使用完整的练习回答标题和提示', async () => {
    const previousLanguage = i18n.language;
    await i18n.changeLanguage('en');

    try {
      const { container } = renderCard();
      expect(
        container.querySelector('[data-candidate-answer-input]')?.getAttribute('aria-label')
      ).toBe('Your answer');
      expect(
        container
          .querySelector('[data-candidate-answer-input]')
          ?.getAttribute('data-placeholder')
      ).toBe('Type your answer or start speaking.');
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it('隐藏参考答案时只允许揭晓，揭晓后完整展示摘要、要点和解释', () => {
    const onRevealReference = vi.fn();
    const { container } = renderCard(hiddenModel, { onRevealReference });

    expect(container.textContent).not.toContain(hiddenModel.card.summary);
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-reveal-practice-reference]')
        ?.click()
    );
    expect(onRevealReference).toHaveBeenCalledTimes(1);

    const revealedModel: PracticeCardDisplayModel = {
      ...hiddenModel,
      referenceVisibility: 'revealed',
    };
    const revealed = renderCard(revealedModel).container;
    expect(
      revealed
        .querySelector('[data-practice-card]')
        ?.getAttribute('data-practice-reference-visibility')
    ).toBe('revealed');
    expect(revealed.textContent).toContain(hiddenModel.card.summary);
    expect(revealed.textContent).toContain(hiddenModel.card.keyPoints![0]!);
    expect(revealed.textContent).toContain(hiddenModel.card.explanation);
  });

  it('根据设置页能力展示复习专用设备选择和对应录音动作', () => {
    const onSelectDevice = vi.fn();
    const onToggleCapture = vi.fn();
    const { container } = renderCard(hiddenModel, {
      onSelectDevice,
      onToggleCapture,
    });

    expect(container.textContent).toContain('实时转写');
    act(() => {
      const select = container.querySelector<HTMLSelectElement>(
        '[data-practice-audio-device]'
      );
      if (!select) return;
      select.value = 'usb-mic';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-toggle-practice-capture]')
        ?.click()
    );
    expect(onSelectDevice).toHaveBeenCalledWith('usb-mic');
    expect(onToggleCapture).toHaveBeenCalledTimes(1);
  });

  it('揭晓后保留四级自评，只有可提交状态才能保存并推进下一张', () => {
    const onSelectRating = vi.fn();
    const onSubmitAndAdvance = vi.fn();
    const revealedModel: PracticeCardDisplayModel = {
      ...hiddenModel,
      referenceVisibility: 'revealed',
    };
    const { container } = renderCard(revealedModel, {
      onSelectRating,
      onSubmitAndAdvance,
    });

    expect(container.querySelectorAll('[data-practice-rating]')).toHaveLength(4);
    expect(container.querySelector('[data-practice-rating-controls]')?.classList.contains('app-no-drag')).toBe(true);
    expect(container.querySelector('[data-practice-rating-controls]')?.closest('[data-card-viewport-surface]')).toBeNull();
    expect(
      container.querySelector<HTMLButtonElement>('[data-submit-practice]')
        ?.disabled
    ).toBe(true);
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-practice-rating="good"]')
        ?.click()
    );
    expect(onSelectRating).toHaveBeenCalledWith('good');

    const submittableModel: PracticeCardDisplayModel = {
      ...revealedModel,
      rating: {
        selectedRating: 'good',
        canSubmit: true,
      },
    };
    const submittable = renderCard(submittableModel, {
      onSubmitAndAdvance,
    }).container;
    act(() =>
      submittable
        .querySelector<HTMLButtonElement>('[data-submit-practice]')
        ?.click()
    );
    expect(onSubmitAndAdvance).toHaveBeenCalledTimes(1);
  });
});

it('语音错误不占用卡片正文，设备选择使用中性空态', () => {
  const { container } = renderCard({ ...hiddenModel, speech: { ...hiddenModel.speech, devices: [], availability: 'device_missing', captureStatus: 'unavailable', statusMessage: '未检测到可用输入设备' } });
  expect(container.querySelector('[data-practice-speech-notice]')).toBeNull();
  expect(container.textContent).not.toContain('未检测到可用输入设备');
});
