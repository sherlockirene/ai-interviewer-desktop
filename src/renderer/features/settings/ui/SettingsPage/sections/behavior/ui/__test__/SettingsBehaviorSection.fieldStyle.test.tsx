// @vitest-environment jsdom
// Verifies behavior section fields use the lightweight C-style control look.

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { SettingsBehaviorSection } from '../SettingsBehaviorSection';

const createProps = () => ({
  text: {
    heading: '高级设置',
    description: 'desc',
    silenceLabel: '自动提交静默时长 (ms)',
    minCharsLabel: '自动提交最少字符数',
    sentenceWindowLabel: '句窗',
    sentenceTrimLeadingSilenceLabel: 'trim',
    sentenceMinSpeechMsLabel: 'min speech',
    vadEngineLabel: 'VAD',
    vadCompactEnabledLabel: 'compact',
    vadEngineOptions: {
      energy: 'Energy',
      silero: 'Silero',
    },
    timeoutLabel: 'AI 请求超时 (ms)',
    formatLabel: '问题清洗',
    formatOptions: {
      basic: '基础清洗（推荐）',
      structured: '结构化',
    },
  },
  sttAutoCommitSilenceMs: 900,
  sttAutoCommitMinChars: 6,
  sttSentenceWindowSec: 60,
  sttSentenceTrimLeadingSilence: true,
  sttSentenceMinSpeechMs: 300,
  sttVadEngine: 'energy' as const,
  sttVadCompactEnabled: true,
  sttSessionMode: 'continuous_stream' as const,
  aiRequestTimeoutMs: 30000,
  questionFormatStrategy: 'basic' as const,
  onSttAutoCommitSilenceMsChange: vi.fn(),
  onSttAutoCommitMinCharsChange: vi.fn(),
  onSttSentenceWindowSecChange: vi.fn(),
  onSttSentenceTrimLeadingSilenceChange: vi.fn(),
  onSttSentenceMinSpeechMsChange: vi.fn(),
  onSttVadEngineChange: vi.fn(),
  onSttVadCompactEnabledChange: vi.fn(),
  onAiRequestTimeoutMsChange: vi.fn(),
  onQuestionFormatStrategyChange: vi.fn(),
});

describe('SettingsBehaviorSection field style', () => {
  it('applies lightweight c-style classes to numeric inputs and selects', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<SettingsBehaviorSection {...createProps()} />);
    });

    const timeoutInput = container.querySelector(
      'input[aria-label="AI 请求超时 (ms)"]'
    ) as HTMLInputElement | null;
    expect(timeoutInput).not.toBeNull();
    expect(timeoutInput?.className).toContain('bg-[var(--ui-surface-input)]');
    expect(timeoutInput?.className).toContain('ui-field');

    const formatSelect = container.querySelector(
      'select[aria-label="问题清洗"]'
    ) as HTMLSelectElement | null;
    expect(formatSelect).not.toBeNull();
    expect(formatSelect?.className).toContain('bg-[var(--ui-surface-input)]');
    expect(formatSelect?.className).toContain('ui-field');

    root.unmount();
    document.body.removeChild(container);
  });
});
