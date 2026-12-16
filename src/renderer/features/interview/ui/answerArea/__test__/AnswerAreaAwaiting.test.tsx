// Tests for AnswerAreaAwaiting reasoning rendering stability.
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnswerAreaAwaiting } from '../AnswerAreaAwaiting';

const mockUseLineTypewriter = vi.hoisted(() => vi.fn());

vi.mock('../useLineTypewriter', () => ({
  useLineTypewriter: (...args: unknown[]) => mockUseLineTypewriter(...args),
}));

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('AnswerAreaAwaiting', () => {
  it('does not add a divider above QA content while streaming', () => {
    mockUseLineTypewriter.mockReturnValue({ lines: [], isComplete: true });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <AnswerAreaAwaiting
          surfaceVariant="qa-card"
          streamState={{
            phase: 'streaming',
            partialAnswer: {
              summary: '正在生成的摘要',
              keyPoints: [],
              explanation: '',
              fieldStatus: {
                summary: 'streaming',
                keyPoints: 'pending',
                explanation: 'pending',
              },
            },
            deltaCount: 1,
          }}
        />
      );
    });

    const section = container.querySelector(
      '[data-answer-area-awaiting-surface="qa-card"]'
    );
    expect(section).not.toBeNull();
    expect(section?.classList.contains('border-t')).toBe(false);
  });

  it('does not add a divider above QA content before streaming starts', () => {
    mockUseLineTypewriter.mockReturnValue({ lines: [], isComplete: true });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<AnswerAreaAwaiting surfaceVariant="qa-card" />);
    });

    const section = container.querySelector(
      '[data-answer-area-awaiting-surface="qa-card"]'
    );
    expect(section).not.toBeNull();
    expect(section?.classList.contains('border-t')).toBe(false);
  });

  it('does not emit duplicate key warnings when reasoning lines repeat', () => {
    mockUseLineTypewriter.mockReturnValue({
      lines: ['```', '```'],
      isComplete: true,
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <AnswerAreaAwaiting
          streamState={{
            phase: 'streaming',
            partialAnswer: {
              summary: '',
              keyPoints: [],
              explanation: '',
              reasoning: '```\\n```',
              fieldStatus: {
                summary: 'pending',
                keyPoints: 'pending',
                explanation: 'pending',
              },
            },
            deltaCount: 1,
          }}
        />
      );
    });

    expect(container.textContent).toContain('```');
    expect(consoleError).not.toHaveBeenCalledWith(
      expect.stringContaining('Encountered two children with the same key')
    );
  });
});

describe('AnswerAreaAwaiting token telemetry bug', () => {
  beforeEach(() => {
    mockUseLineTypewriter.mockReturnValue({
      lines: ['Analyzing candidate profile...'],
      isComplete: false,
    });
  });

  it('shows token telemetry from canonical snapshot input', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <AnswerAreaAwaiting
          streamState={{
            phase: 'streaming',
            partialAnswer: {
              summary: 'Summary preview',
              keyPoints: ['Point 1'],
              explanation: '',
              reasoning: 'Analyzing candidate profile...',
              fieldStatus: {
                summary: 'streaming',
                keyPoints: 'streaming',
                explanation: 'pending',
              },
            },
            deltaCount: 5,
            firstDeltaAt: 300,
          }}
          {...({
            tokenTelemetry: {
              estimatedInputTokens: 128,
              estimatedOutputTokens: 512,
              source: 'estimated',
            },
          } as Record<string, unknown>)}
        />
      );
    });

    const content = container.textContent ?? '';
    expect(content.includes('128')).toBe(true);
    expect(content.includes('512')).toBe(true);
    expect(content.includes('300')).toBe(true);
  });

  it('does not read legacy stream telemetry for token display', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <AnswerAreaAwaiting
          streamState={{
            phase: 'streaming',
            partialAnswer: {
              summary: '',
              keyPoints: [],
              explanation: '',
              reasoning: '',
              fieldStatus: {
                summary: 'pending',
                keyPoints: 'pending',
                explanation: 'pending',
              },
            },
            deltaCount: 10,
            firstDeltaAt: 250,
          }}
          {...({
            tokenTelemetry: null,
          } as Record<string, unknown>)}
        />
      );
    });

    const content = container.textContent ?? '';
    expect(content.includes('999')).toBe(false);
    expect(content.includes('888')).toBe(false);
    expect(content.includes('250')).toBe(true);
  });
});
