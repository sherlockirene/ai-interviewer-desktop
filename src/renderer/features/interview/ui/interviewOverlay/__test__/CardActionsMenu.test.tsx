// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from 'i18n/index';
import { CardActionsMenu } from '../CardActionsMenu';

type RenderResult = {
  container: HTMLDivElement;
  root: Root;
  onDeleteCard: ReturnType<typeof vi.fn>;
  onRequestDelete: ReturnType<typeof vi.fn>;
  onGenerateReview: ReturnType<typeof vi.fn>;
};

const mounted: RenderResult[] = [];

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

const renderMenu = (
  props: Partial<React.ComponentProps<typeof CardActionsMenu>> = {}
): RenderResult => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onDeleteCard = vi.fn();
  const onRequestDelete = vi.fn();
  const onGenerateReview = vi.fn();
  act(() => {
    root.render(
      <CardActionsMenu
        cardId="card-1"
        questionText="Question"
        answer={{ summary: 'Answer', keyPoints: [], explanation: '' }}
        onDeleteCard={onDeleteCard}
        onRequestDelete={onRequestDelete}
        onGenerateReview={onGenerateReview}
        {...props}
      />
    );
  });
  const result = {
    container,
    root,
    onDeleteCard,
    onRequestDelete,
    onGenerateReview,
  };
  mounted.push(result);
  return result;
};

afterEach(async () => {
  for (const item of mounted.splice(0)) {
    act(() => item.root.unmount());
    item.container.remove();
  }
  vi.restoreAllMocks();
  await i18n.changeLanguage('zh-CN');
});

describe('CardActionsMenu', () => {
  it('copies the whole card', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const { container } = renderMenu();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-card-action="copy"]')
        ?.click();
    });

    expect(writeText).toHaveBeenCalledWith('问题：\nQuestion\n\n答案：\nAnswer');
  });

  it('delegates deletion confirmation to the global dialog host', () => {
    const { container, onDeleteCard, onRequestDelete } = renderMenu();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-card-action="delete"]')
        ?.click();
    });
    expect(onDeleteCard).not.toHaveBeenCalled();
    expect(onRequestDelete).toHaveBeenCalledWith({
      cardId: 'card-1',
      questionText: 'Question',
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('generates review from the card menu', () => {
    const { container, onGenerateReview } = renderMenu();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-card-action="generate-review"]')
        ?.click();
    });

    expect(onGenerateReview).toHaveBeenCalledWith('card-1', undefined);
    expect(container.querySelector('[data-card-action="generate-review"]')).toBeNull();
  });

  it('shows card review generation progress in the menu', () => {
    const { container, onGenerateReview } = renderMenu({
      reviewStatus: 'generating',
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });
    const reviewButton = container.querySelector<HTMLButtonElement>(
      '[data-card-action="generate-review"]'
    );

    expect(reviewButton?.textContent).toContain('生成中');
    expect(reviewButton?.disabled).toBe(true);
    act(() => {
      reviewButton?.click();
    });
    expect(onGenerateReview).not.toHaveBeenCalled();
  });

  it('shows regenerate review label after a review exists', () => {
    const { container } = renderMenu({
      reviewStatus: 'ready',
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });

    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-card-action="generate-review"]'
      )?.textContent
    ).toContain('重新生成复盘');
  });

  it('closes the open menu when clicking outside the trigger and menu', () => {
    const { container } = renderMenu();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });
    expect(
      container.querySelector('[data-card-action="generate-review"]')
    ).not.toBeNull();

    act(() => {
      document.body.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true })
      );
    });

    expect(
      container.querySelector('[data-card-action="generate-review"]')
    ).toBeNull();
  });

  it('shows assessment labels for interviewer-mode card actions', () => {
    const { container } = renderMenu({
      reviewStatus: 'ready',
      reviewActionKind: 'assessment',
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });

    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-card-action="generate-review"]'
      )?.textContent
    ).toContain('重新生成评分');
  });

  it('uses i18n text for review actions in English', async () => {
    await i18n.changeLanguage('en');
    const { container } = renderMenu({
      reviewStatus: 'ready',
      reviewActionKind: 'assessment',
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="Card actions"]')
        ?.click();
    });

    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-card-action="generate-review"]'
      )?.textContent
    ).toContain('Regenerate assessment');
  });

  it('requests forced review generation when regenerating an existing review', () => {
    const { container, onGenerateReview } = renderMenu({
      reviewStatus: 'ready',
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="卡片操作"]')
        ?.click();
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-card-action="generate-review"]')
        ?.click();
    });

    expect(onGenerateReview).toHaveBeenCalledWith('card-1', {
      force: true,
    });
  });

});
