// 中文：本地模型卡片预览必须解释未部署状态，并在 Story 中模拟完整状态切换。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalModelCardActionsPreview } from '../LocalModelCardActionsPreview';

const roots: Root[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

const renderPreview = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<LocalModelCardActionsPreview />));
  return container;
};

describe('本地模型卡片操作视觉预览', () => {
  it('同时展示六种状态，并解释未部署时为什么不能选择', () => {
    const container = renderPreview();

    expect(container.querySelectorAll('[data-testid^="local-model-card-"]')).toHaveLength(6);

    const missingCard = container.querySelector(
      '[data-testid="local-model-card-tesseract-missing"]'
    );
    expect(missingCard?.textContent).toContain('部署后即可选择');
    expect(missingCard?.textContent).toContain('下载并部署');
    expect(
      Array.from(missingCard?.querySelectorAll('button') ?? []).some(button =>
        button.textContent?.includes('选择')
      )
    ).toBe(false);
  });

  it('把可选择和已选择按钮固定在卡片右上角', () => {
    const container = renderPreview();
    const readyCard = container.querySelector(
      '[data-testid="local-model-card-tesseract-ready"]'
    );
    const selectedCard = container.querySelector(
      '[data-testid="local-model-card-ppocr-selected"]'
    );
    const readySelectionButton = readyCard?.querySelector(
      '.local-preview-card__header [data-preview-action="select"]'
    );
    const selectedStatusButton = selectedCard?.querySelector(
      '.local-preview-card__header [data-preview-action="selected"]'
    );

    expect(readySelectionButton?.textContent ?? '').toContain('选择');
    expect(selectedStatusButton?.textContent ?? '').toContain('已选择');
    expect(readySelectionButton?.querySelector('svg')).toBeNull();
    expect(selectedStatusButton?.querySelector('svg')).toBeTruthy();
    expect(readyCard?.querySelector('.local-preview-card__footer button')).toBeNull();
    expect(selectedCard?.querySelector('.local-preview-card__footer button')).toBeNull();
  });

  it('把部署状态放在卡片内容区，右上角不显示其他状态徽标', () => {
    const container = renderPreview();
    const stateLocations = [
      ['tesseract-missing', '未部署', '.local-preview-card__state'],
      ['ppocr-downloading', '正在下载资源', '.local-preview-card__progress-copy'],
      ['sherpa-paused', '下载已暂停', '.local-preview-card__progress-copy'],
      ['kokoro-failed', '下载失败', '.local-preview-card__state'],
      ['tesseract-ready', '已部署', '.local-preview-card__state'],
    ] as const;

    for (const [cardId, label, location] of stateLocations) {
      const card = container.querySelector(
        `[data-testid="local-model-card-${cardId}"]`
      );
      expect(
        card?.querySelector('.local-preview-card__header [data-phase]')
      ).toBeNull();
      expect(card?.querySelector(location)?.textContent).toContain(label);
    }
  });

  it('下载、暂停、继续、取消、重试和选择操作会切换演示状态', () => {
    const container = renderPreview();

    const clickAction = (cardId: string, action: string) => {
      const card = container.querySelector(
        `[data-testid="local-model-card-${cardId}"]`
      );
      const button = Array.from(card?.querySelectorAll('button') ?? []).find(
        item => item.textContent?.trim() === action
      );
      act(() => button?.click());
      return card;
    };

    expect(clickAction('tesseract-missing', '下载并部署')?.getAttribute('data-state')).toBe(
      'downloading'
    );
    expect(clickAction('ppocr-downloading', '暂停')?.getAttribute('data-state')).toBe(
      'paused'
    );
    expect(clickAction('ppocr-downloading', '取消')?.getAttribute('data-state')).toBe(
      'missing'
    );
    expect(clickAction('sherpa-paused', '继续下载')?.getAttribute('data-state')).toBe(
      'downloading'
    );
    expect(clickAction('kokoro-failed', '重试')?.getAttribute('data-state')).toBe(
      'downloading'
    );
    expect(clickAction('tesseract-ready', '选择')?.getAttribute('data-state')).toBe(
      'selected'
    );
  });
});
