// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ByokBaseline } from './ByokBaseline';
import { ByokInteractive } from './ByokInteractive';
import { BYOK_QUESTION } from './byokViewState';
import {
  LIVE_INTERVIEW_GUIDANCE_ANSWERS,
  LIVE_INTERVIEW_GUIDANCE_QUESTIONS,
} from '../interview/live-interview-guidance-v1/liveInterviewGuidanceContent';
import {
  BYOK_DEEPSEEK_API_MODEL_IDS,
  BYOK_DEEPSEEK_FLASH,
  BYOK_STORY_STAGE_LABELS,
} from './byokStoryStages';

afterEach(cleanup);

it('shows the official DeepSeek API model catalog in the frame-projected picker', () => {
  render(<ByokBaseline stage="model-picker-open" />);

  const options = BYOK_DEEPSEEK_API_MODEL_IDS.map(id =>
    screen.getByTestId(`provider-model-option-${id}`)
  );
  expect(options.map(option => option.getAttribute('data-provider-model-option')))
    .toEqual([...BYOK_DEEPSEEK_API_MODEL_IDS]);
  expect(options.map(option => option.textContent)).toEqual([
    'DeepSeek-V4.1-Flash',
    'DeepSeek-V4-Pro',
  ]);
});

it('closes the saved form from its frame stage and keeps the model selector mounted', () => {
  const { rerender } = render(<ByokBaseline stage="credential-saved" />);
  expect(screen.getByTestId('byok-add-form')).toBeTruthy();
  expect(screen.getByTestId('byok-add-status').textContent).toMatch(/Saved|已保存/);

  rerender(<ByokBaseline stage="credential-closed" />);

  expect(screen.queryByTestId('byok-add-form')).toBeNull();
  expect(screen.getByTestId('provider-model-trigger')).toBeTruthy();
});

it('shows the official DeepSeek V4.1 Flash display name and API ID in the story stage', () => {
  render(<ByokBaseline stage="model-selected" />);

  const selector = screen.getByTestId('provider-model-trigger');
  expect(selector.textContent).toContain(BYOK_DEEPSEEK_FLASH.officialName);
  expect(BYOK_STORY_STAGE_LABELS['model-selected']).toContain(
    BYOK_DEEPSEEK_FLASH.officialName
  );
  expect(BYOK_STORY_STAGE_LABELS['model-selected']).not.toContain(
    BYOK_DEEPSEEK_FLASH.apiId
  );
});

it('shows the official model name in Token Usage while retaining the API ID in mock state', () => {
  render(<ByokBaseline stage="usage-proof" />);

  const tokenUsage = screen.getByTestId('token-usage-display');
  expect(tokenUsage.textContent).toContain(BYOK_DEEPSEEK_FLASH.officialName);
  expect(tokenUsage.textContent).not.toContain(BYOK_DEEPSEEK_FLASH.apiId);
  expect(tokenUsage.textContent).toContain('684');
  expect(tokenUsage.textContent).toContain('126');
});

it('keeps the existing Q1 answer visible beneath the live Q2 transcript', () => {
  render(<ByokBaseline stage="transcribing" transcriptProgress={0.24} />);

  expect(screen.getByText(LIVE_INTERVIEW_GUIDANCE_QUESTIONS.q1)).toBeTruthy();
  expect(
    screen.getByText(LIVE_INTERVIEW_GUIDANCE_ANSWERS.q1.summary)
  ).toBeTruthy();
  expect(screen.getByText('如果扣减成功，')).toBeTruthy();
});

it('keeps the yellow AI services phrase together and matches the definition size', () => {
  const { rerender } = render(<ByokBaseline stage="byok-hook" />);
  const hook = screen.getByTestId('byok-opening-copy');
  const highlighted = screen.getByTestId('byok-hook-highlight');

  expect(highlighted.textContent).toBe('AI 服务');
  expect(highlighted.style.whiteSpace).toBe('nowrap');

  rerender(<ByokBaseline stage="byok-definition" />);
  expect(screen.getByTestId('byok-opening-copy').style.fontSize).toBe(
    hook.style.fontSize
  );
});

it('breaks opening black-screen copy at complete clause boundaries', () => {
  const { rerender } = render(<ByokBaseline stage="byok-hook" />);

  const readLines = () =>
    Array.from(
      screen
        .getByTestId('byok-opening-copy')
        .querySelectorAll<HTMLElement>('[data-byok-copy-line]')
    );

  expect(readLines().map(line => line.textContent)).toEqual([
    '我已经有自己的 AI 服务了，',
    '可以使用吗？',
  ]);
  expect(readLines().map(line => line.classList.contains('block'))).toEqual([
    true,
    true,
  ]);

  rerender(<ByokBaseline stage="byok-definition" />);
  expect(readLines().map(line => line.textContent)).toEqual([
    'BYOK：用自己的 API Key，',
    '模型由你选。',
  ]);
  expect(readLines().map(line => line.classList.contains('block'))).toEqual([
    true,
    true,
  ]);
});

it('applies the same dark blue product theme to settings and interview screens', () => {
  const { rerender } = render(<ByokBaseline stage="settings-home" />);
  const settings = screen.getByTestId('e06-byok-settings');
  expect(settings.getAttribute('data-ui-theme')).toBe('');
  expect(settings.getAttribute('data-theme-mode')).toBe('dark');
  expect(settings.getAttribute('data-theme-accent')).toBe('blue');

  rerender(<ByokBaseline stage="transcribing" transcriptProgress={0.5} />);
  const interview = screen.getByTestId('e06-byok-interview');
  expect(interview.getAttribute('data-ui-theme')).toBe('');
  expect(interview.getAttribute('data-theme-mode')).toBe('dark');
  expect(interview.getAttribute('data-theme-accent')).toBe('blue');
});

it('opens settings from the real account footer menu on the home screen', () => {
  render(<ByokBaseline stage="home" navigationMode="real" />);

  const accountEntry = screen.getByTestId('account-entry-trigger');
  expect(accountEntry.textContent).toMatch(/未登录|Not signed in/);
  expect(
    screen.queryByRole('button', { name: /^(设置|Settings)$/ })
  ).toBeNull();

  fireEvent.click(accountEntry);
  const settingsAction = screen.getByTestId('account-entry-settings');
  expect(settingsAction.textContent).toMatch(/设置|Settings/);

  fireEvent.click(settingsAction);
  expect(screen.getByRole('heading', { name: /^(设置|Settings)$/ })).toBeDefined();
  expect(
    screen
      .getByTestId('settings-section-nav-account')
      .getAttribute('aria-selected')
  ).toBe('true');
});

it('projects the selected settings section from the active story stage', () => {
  const { rerender } = render(<ByokBaseline stage="settings-home" />);
  act(() => fireEvent.click(screen.getByTestId('settings-section-nav-account')));
  expect(
    screen.getByTestId('settings-section-nav-account').getAttribute('aria-selected')
  ).toBe('true');

  rerender(<ByokBaseline stage="ai-services" />);
  expect(
    screen.getByTestId('settings-section-nav-provider').getAttribute('aria-selected')
  ).toBe('true');
  expect(screen.getByRole('heading', { name: /AI 服务|AI Services/ })).toBeTruthy();
});

it('shows the real anonymous account panel when E06 opens settings', () => {
  render(<ByokBaseline stage="settings-home" />);

  const settings = screen.getByTestId('e06-byok-settings');
  expect(settings.querySelector('[data-testid="auth-session-settings-section"]'))
    .not.toBeNull();
  expect(settings.textContent).toMatch(/账号会话|账户会话|Account session/i);
  expect(screen.getByLabelText(/邮箱或体验账号|Email or trial account/i)).toBeTruthy();
  expect(screen.getByLabelText(/^密码|^Password/i)).toBeTruthy();
});

it('shows the credential form directly from the credential-form story stage', () => {
  render(<ByokBaseline stage="credential-form" />);

  expect(screen.getByTestId('byok-add-form')).toBeTruthy();
});

it('projects the account menu open at its story stage without clicking the DOM', () => {
  render(<ByokBaseline stage="account-menu-open" />);

  expect(screen.getByTestId('account-entry-trigger').getAttribute('aria-expanded'))
    .toBe('true');
  expect(screen.getByTestId('account-entry-settings')).toBeTruthy();
});

it('projects the provider picker open at its story stage', () => {
  render(<ByokBaseline stage="credential-provider-menu" />);

  expect(screen.getByTestId('byok-provider-trigger').getAttribute('aria-expanded'))
    .toBe('true');
  expect(screen.getByTestId('byok-provider-options')).toBeTruthy();
  expect(
    screen
      .getByTestId('byok-provider-option-deepseek')
      .getAttribute('aria-selected')
  ).toBe('false');
});

it('projects the model picker open at its story stage', () => {
  render(<ByokBaseline stage="model-picker-open" />);

  expect(screen.getByTestId('provider-model-trigger').getAttribute('aria-expanded'))
    .toBe('true');
  expect(screen.getByTestId('provider-model-popover')).toBeTruthy();
});

it('shows the provider choice and progressively enters the user API key', () => {
  render(<ByokInteractive />);
  const stage = screen.getByLabelText('选择 E06 阶段');
  const selectStage = (value: string) =>
    act(() => fireEvent.change(stage, { target: { value } }));

  selectStage('home');
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.click(screen.getByTestId('account-entry-settings'));
  selectStage('settings-home');
  expect(
    screen
      .getByTestId('settings-section-nav-account')
      .getAttribute('aria-selected')
  ).toBe('true');
  selectStage('ai-services');
  expect(
    screen
      .getByTestId('settings-section-nav-provider')
      .getAttribute('aria-selected')
  ).toBe('true');
  selectStage('credential-form');
  const provider = screen.getByTestId('byok-provider-trigger');
  expect(provider.textContent).toContain('OpenAI');
  fireEvent.click(provider);
  fireEvent.click(screen.getByTestId('byok-provider-option-deepseek'));
  expect(screen.getByTestId('byok-provider-trigger').textContent).toContain(
    'DeepSeek'
  );

  selectStage('credential-key-entered');
  const key = screen.getByTestId(
    'byok-field-deepseek-apiKey'
  ) as HTMLInputElement;
  const partialKey = key.value;
  expect(partialKey.length).toBeGreaterThan(0);
  expect(partialKey.length).toBeLessThan(27);
  act(() =>
    fireEvent.change(screen.getByLabelText('API Key 输入进度'), {
      target: { value: '1' },
    })
  );
  expect(key.value.length).toBe(27);

  expect(BYOK_STORY_STAGE_LABELS['credential-key-entered']).toBe(
    '填入您自己的 API Key'
  );
});

it('validates the entered demo key locally and shows a success message', async () => {
  vi.useFakeTimers();
  try {
    render(<ByokInteractive />);
    const stage = screen.getByLabelText('选择 E06 阶段');
    const selectStage = (value: string) =>
      act(() => fireEvent.change(stage, { target: { value } }));

    selectStage('home');
    fireEvent.click(screen.getByTestId('account-entry-trigger'));
    fireEvent.click(screen.getByTestId('account-entry-settings'));
    selectStage('ai-services');
    selectStage('credential-form');
    fireEvent.click(screen.getByTestId('byok-provider-trigger'));
    fireEvent.click(screen.getByTestId('byok-provider-option-deepseek'));
    selectStage('credential-key-entered');
    act(() =>
      fireEvent.change(screen.getByLabelText('API Key 输入进度'), {
        target: { value: '1' },
      })
    );

    fireEvent.click(screen.getByTestId('byok-add-submit'));
    expect(screen.getByTestId('byok-add-status').textContent).toMatch(
      /验证中|Validating/
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });
    expect(screen.getByTestId('byok-add-status').textContent).toMatch(
      /已保存|Saved/
    );
  } finally {
    vi.useRealTimers();
  }
});

it('automatically demonstrates the complete local BYOK-to-token-usage flow', async () => {
  vi.useFakeTimers();
  const clickSequence: string[] = [];
  const pickerOpenedAt = new Map<string, number>();
  const selectionDwellMs: number[] = [];
  const trackClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (!target) return;
    const testId = target.closest<HTMLElement>('[data-testid]')?.dataset.testid;
    if (testId) clickSequence.push(testId);
    if (testId === 'byok-provider-trigger') {
      pickerOpenedAt.set('provider', Date.now());
    }
    if (testId === 'provider-model-trigger') {
      pickerOpenedAt.set('model', Date.now());
    }
  };
  const trackOptionClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (!target) return;
    const option = target.closest<HTMLElement>('[data-testid]')?.dataset.testid;
    const key = option?.startsWith('byok-provider-option-')
      ? 'provider'
      : option?.startsWith('provider-model-option-')
        ? 'model'
        : null;
    const openedAt = key ? pickerOpenedAt.get(key) : undefined;
    if (openedAt !== undefined) {
      selectionDwellMs.push(Date.now() - openedAt);
    }
  };
  document.addEventListener('click', trackClick, true);
  document.addEventListener('click', trackOptionClick, true);
  try {
    render(<ByokInteractive />);
    fireEvent.click(screen.getByRole('button', { name: '播放完整演示' }));

    for (let tick = 0; tick < 240; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
    }

    expect(screen.queryByTestId('account-entry-trigger')).not.toBeNull();
    expect(screen.getByTestId('byok-auto-demo-status').textContent).toMatch(
      /演示完成/
    );
    expect(
      (screen.getByLabelText('选择 E06 阶段') as HTMLSelectElement).value
    ).toBe('usage-proof');
    expect(screen.getByTestId('e06-byok-interview')).toBeTruthy();
    expect(
      clickSequence.filter(testId =>
        [
          'byok-add-toggle',
          'byok-provider-trigger',
          'byok-provider-option-deepseek',
          'byok-add-submit',
          'byok-add-cancel',
          'provider-model-trigger',
          `provider-model-option-${BYOK_DEEPSEEK_FLASH.apiId}`,
        ].includes(testId)
      )
    ).toEqual([
      'byok-add-toggle',
      'byok-provider-trigger',
      'byok-provider-option-deepseek',
      'byok-add-submit',
      'byok-add-cancel',
      'provider-model-trigger',
      `provider-model-option-${BYOK_DEEPSEEK_FLASH.apiId}`,
    ]);
    expect(selectionDwellMs).toEqual([expect.any(Number), expect.any(Number)]);
    expect(selectionDwellMs.every(dwell => dwell >= 600)).toBe(true);
  } finally {
    document.removeEventListener('click', trackClick, true);
    document.removeEventListener('click', trackOptionClick, true);
    vi.useRealTimers();
  }
});

it('renders live STT words in the pending editor while transcription is active', () => {
  render(<ByokBaseline stage="transcribing" transcriptProgress={0.5} />);

  const interview = screen.getByTestId('e06-byok-interview');
  expect(interview.className).toContain('dark');
  const partial = screen.getByTestId('pending-stt-inline-partial');
  expect(partial.textContent?.trim()).toBeTruthy();
  expect(partial.textContent).not.toContain('undefined');
});

it('keeps the finalized STT question in the pending editor before Send', () => {
  render(
    <ByokBaseline stage="pending" transcriptProgress={1} answerProgress={0} />
  );

  const editor = screen.getByTestId(
    'pending-question-textarea'
  ) as HTMLTextAreaElement;
  expect(editor.value).toBe(BYOK_QUESTION);
});
