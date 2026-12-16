// @vitest-environment jsdom
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';
import { describe, expect, it } from 'vitest';
import { QuestionArea } from 'renderer/features/interview/ui';

describe('QuestionArea behavior', () => {
  it('keeps edit mode while typing when parent syncs finalizedQuestion', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    let question = 'Initial question';

    const render = () => {
      act(() => {
        root.render(
          React.createElement(QuestionArea, {
            finalizedQuestion: question,
            onQuestionChange: value => {
              question = value;
              render();
            },
            onGenerateAnswer: () => undefined,
          })
        );
      });
    };

    render();

    const editButton = container.querySelector('button');
    if (!editButton) {
      throw new Error('Edit button not found');
    }
    act(() => {
      editButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const textarea = container.querySelector(
      'textarea[aria-label="Editable question text"]'
    ) as HTMLTextAreaElement | null;
    if (!textarea) {
      throw new Error('Textarea not found after entering edit mode');
    }

    act(() => {
      textarea.value = 'Initial question a';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const textareaAfterInput = container.querySelector(
      'textarea[aria-label="Editable question text"]'
    );
    expect(textareaAfterInput).not.toBeNull();
  });

  it('triggers stop callback when awaiting state stop button is clicked', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const onStopAnswer = vi.fn();

    act(() => {
      root.render(
        React.createElement(QuestionArea, {
          finalizedQuestion: 'Question text',
          onGenerateAnswer: () => undefined,
          onStopAnswer,
          isAwaiting: true,
        })
      );
    });

    const stopButton = container.querySelector(
      'button[aria-label="Stop"]'
    ) as HTMLButtonElement | null;
    if (!stopButton) {
      throw new Error('Stop button not found');
    }
    const stopClassName = stopButton.getAttribute('class') ?? '';
    expect(stopClassName).toContain('text-[color:var(--ui-text-secondary)]');
    expect(stopClassName).toContain('h-6');
    expect(stopClassName).toContain('rounded-md');
    const stopGlyph = stopButton.querySelector(
      '[data-testid="question-area-stop-glyph"]'
    );
    expect(stopGlyph).not.toBeNull();
    expect(stopGlyph?.getAttribute('class')).toContain('bg-current');
    act(() => {
      stopButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onStopAnswer).toHaveBeenCalledTimes(1);
  });

  it('keeps question bubble visually secondary to emphasize answer content', () => {
    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(
        React.createElement(QuestionArea, {
          finalizedQuestion: 'Question text',
          onGenerateAnswer: () => undefined,
        })
      );
    });

    const bubble = container.querySelector(
      'button[aria-label="Interview question"]'
    ) as HTMLButtonElement | null;
    if (!bubble) {
      throw new Error('Question bubble not found');
    }
    const bubbleClassName = bubble.getAttribute('class') ?? '';
    expect(bubbleClassName).toContain('text-sm');
    expect(bubbleClassName.includes('text-lg')).toBe(false);

    const accentLine = bubble.querySelector('span[class*="violet"]');
    expect(accentLine).toBeNull();
  });

  it('collapses long question preview and expands on single click', () => {
    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(
        React.createElement(QuestionArea, {
          finalizedQuestion:
            'line-1\nline-2\nline-3\nline-4\nline-5\nline-6',
          onGenerateAnswer: () => undefined,
        })
      );
    });

    const previewText = container.querySelector(
      '[data-testid="question-preview-text"]'
    ) as HTMLParagraphElement | null;
    if (!previewText) {
      throw new Error('Question preview text not found');
    }
    expect(previewText.style.webkitLineClamp).toBe('3');

    const bubble = container.querySelector(
      'button[aria-label="Interview question"]'
    ) as HTMLButtonElement | null;
    if (!bubble) {
      throw new Error('Question bubble not found');
    }
    act(() => {
      bubble.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const expandedPreviewText = container.querySelector(
      '[data-testid="question-preview-text"]'
    ) as HTMLParagraphElement | null;
    if (!expandedPreviewText) {
      throw new Error('Expanded preview text not found');
    }
    expect(expandedPreviewText.style.webkitLineClamp).toBe('');
  });

  it('enters edit mode on double click from preview bubble', () => {
    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(
        React.createElement(QuestionArea, {
          finalizedQuestion: 'Question text',
          onGenerateAnswer: () => undefined,
        })
      );
    });

    const bubble = container.querySelector(
      'button[aria-label="Interview question"]'
    ) as HTMLButtonElement | null;
    if (!bubble) {
      throw new Error('Question bubble not found');
    }
    act(() => {
      bubble.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });

    const textarea = container.querySelector(
      'textarea[aria-label="Editable question text"]'
    );
    expect(textarea).not.toBeNull();
  });

  it('只读组合模式复用问题区但不暴露面试编辑和重新生成动作', () => {
    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(
        React.createElement(QuestionArea, {
          finalizedQuestion: '复习时保持只读的问题',
          onGenerateAnswer: () => undefined,
          interactionMode: 'readonly',
          audioEvidence: React.createElement('div', {
            'data-shared-question-audio': true,
          }),
        })
      );
    });

    expect(container.textContent).toContain('复习时保持只读的问题');
    expect(
      container.querySelector('[data-shared-question-audio]')
    ).not.toBeNull();
    expect(container.querySelector('[data-testid="regenerate-answer-button"]')).toBeNull();
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.textContent).not.toContain('Double-click to edit question.');
  });
});
