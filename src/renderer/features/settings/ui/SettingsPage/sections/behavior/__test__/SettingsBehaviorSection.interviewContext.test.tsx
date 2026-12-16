// @vitest-environment jsdom
/**
 * SettingsBehaviorSection InterviewContext Tests
 *
 * Interview context controls belong to Memory Section under knowledge base,
 * so behavior section should not render interview context switches.
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { SettingsBehaviorSection } from '../ui/SettingsBehaviorSection';

// Minimal text props for testing
const createText = () => ({
  heading: 'Advanced Settings',
  description: 'Tune behavior.',
  silenceLabel: 'Auto-commit silence (ms)',
  minCharsLabel: 'Auto-commit minimum characters',
  sentenceWindowLabel: 'Tencent sentence window (sec, max 60)',
  sentenceTrimLeadingSilenceLabel: 'Trim leading silence before send',
  sentenceMinSpeechMsLabel: 'Minimum speech duration (ms)',
  vadEngineLabel: 'VAD engine',
  vadCompactEnabledLabel: 'Enable mid-sentence silence compaction',
  vadEngineOptions: {
    energy: 'Energy',
    silero: 'Silero',
  },
  timeoutLabel: 'AI request timeout (ms)',
  formatLabel: 'Question cleanup',
  formatOptions: {
    basic: 'Basic',
    structured: 'Structured',
  },
});

// Base props without interview context
const createBaseProps = () => ({
  text: createText(),
  sttAutoCommitSilenceMs: 900,
  sttAutoCommitMinChars: 6,
  sttSentenceWindowSec: 60,
  sttSentenceTrimLeadingSilence: true,
  sttSentenceMinSpeechMs: 300,
  sttVadEngine: 'energy' as const,
  sttVadCompactEnabled: true,
  sttSessionMode: 'sentence_window_commit' as const,
  aiRequestTimeoutMs: 10000,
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

describe('SettingsBehaviorSection InterviewContext', () => {
  it('should not render interview context feature toggle switch', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const props = createBaseProps();

    act(() => {
      root.render(<SettingsBehaviorSection {...props} />);
    });

    const toggle = container.querySelector('[data-interview-context-toggle]');
    expect(toggle).toBeNull();

    root.unmount();
    document.body.removeChild(container);
  });

  it('should not render interview context auto-extract toggle switch', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const props = createBaseProps();

    act(() => {
      root.render(<SettingsBehaviorSection {...props} />);
    });

    // Look for the auto-extract toggle label
    const toggle = container.querySelector('[data-interview-context-auto-extract]');
    expect(toggle).toBeNull();

    root.unmount();
    document.body.removeChild(container);
  });

  it('should not render interview context toggle even when callback is provided', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const mockToggle = vi.fn();
    const props = {
      ...createBaseProps(),
      interviewContextEnabled: false,
      onToggleInterviewContextEnabled: mockToggle,
    };

    act(() => {
      root.render(<SettingsBehaviorSection {...props} />);
    });

    const checkbox = container.querySelector(
      '[data-interview-context-toggle] input[type="checkbox"]'
    ) as HTMLInputElement | null;
    expect(checkbox).toBeNull();
    expect(mockToggle).not.toHaveBeenCalled();

    root.unmount();
    document.body.removeChild(container);
  });

  it('should not render auto-extract toggle even when callback is provided', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const mockToggle = vi.fn();
    const props = {
      ...createBaseProps(),
      interviewContextAutoExtract: true,
      onToggleInterviewContextAutoExtract: mockToggle,
    };

    act(() => {
      root.render(<SettingsBehaviorSection {...props} />);
    });

    const checkbox = container.querySelector(
      '[data-interview-context-auto-extract] input[type="checkbox"]'
    ) as HTMLInputElement | null;
    expect(checkbox).toBeNull();
    expect(mockToggle).not.toHaveBeenCalled();

    root.unmount();
    document.body.removeChild(container);
  });

  it('should not render interview context toggle regardless of state', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const props = {
      ...createBaseProps(),
      interviewContextEnabled: true,
      onToggleInterviewContextEnabled: vi.fn(),
    };

    act(() => {
      root.render(<SettingsBehaviorSection {...props} />);
    });

    const checkbox = container.querySelector(
      '[data-interview-context-toggle] input[type="checkbox"]'
    ) as HTMLInputElement | null;
    expect(checkbox).toBeNull();

    root.unmount();
    document.body.removeChild(container);
  });

  it('should omit auto-extract toggle regardless of interviewContextAutoExtract state', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const props = {
      ...createBaseProps(),
      interviewContextAutoExtract: false,
      onToggleInterviewContextAutoExtract: vi.fn(),
    };

    act(() => {
      root.render(<SettingsBehaviorSection {...props} />);
    });

    const checkbox = container.querySelector(
      '[data-interview-context-auto-extract] input[type="checkbox"]'
    ) as HTMLInputElement | null;
    expect(checkbox).toBeNull();

    root.unmount();
    document.body.removeChild(container);
  });
});
