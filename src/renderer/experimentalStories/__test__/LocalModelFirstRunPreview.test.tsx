// 中文：验证首启本地模型引导以用途选择资源，且不遮断主界面。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalModelFirstRunExperience } from '../LocalModelFirstRunExperience';

const roots: Root[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

const renderExperience = (initialStage?: 'hint' | 'selection' | 'downloading') => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);

  act(() =>
    root.render(
      <LocalModelFirstRunExperience initialStage={initialStage}>
        {({ notification, statusIndicator }) => (
          <main>
            <div data-testid="main-home">主界面</div>
            {notification}
            {statusIndicator}
          </main>
        )}
      </LocalModelFirstRunExperience>
    )
  );

  return container;
};

describe('首次打开本地模型引导预览', () => {
  it('主界面保持可见，按功能选择后开始下载并显示紧凑进度', () => {
    const container = renderExperience();

    expect(container.querySelector('[data-testid="main-home"]')).toBeTruthy();
    expect(
      container.querySelector('[data-testid="notification-banner-item"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="local-model-home-hint"]')
    ).toBeNull();

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="notification-banner-item"] .notification-actions button'
        )
        ?.click()
    );

    const dialog = container.querySelector('dialog');
    expect(dialog?.textContent).toContain('截图识字');
    expect(dialog?.textContent).toContain('语音转文字');
    expect(dialog?.textContent).toContain('题目朗读');

    act(() => {
      container
        .querySelector<HTMLInputElement>('input[aria-label="截图识字"]')
        ?.click();
      container
        .querySelector<HTMLInputElement>('input[aria-label="语音转文字"]')
        ?.click();
    });

    expect(dialog?.textContent).toContain('已选 2 项 · 共 189.7 MiB');

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-testid="download-local-models"]')
        ?.click()
    );

    expect(container.querySelector('dialog')).toBeNull();
    expect(container.querySelector('[data-testid="main-home"]')).toBeTruthy();
    expect(
      container.querySelector('[data-testid="local-model-progress"]')
    ).toBeTruthy();
  });

  it('截图识字用默认 PP-OCR 的下拉框切换到较小的 Tesseract 资源', () => {
    const container = renderExperience('selection');

    act(() =>
      container
        .querySelector<HTMLInputElement>('input[aria-label="截图识字"]')
        ?.click()
    );
    const modelSelect = container.querySelector<HTMLSelectElement>(
      'select[aria-label="截图识字模型"]'
    );
    expect(modelSelect?.value).toBe('ppocr');
    expect(modelSelect?.querySelectorAll('option')).toHaveLength(2);

    act(() => {
      if (!modelSelect) return;
      modelSelect.value = 'tesseract';
      modelSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(container.querySelector('dialog')?.textContent).toContain(
      'Tesseract'
    );
    expect(container.querySelector('dialog')?.textContent).toContain(
      '7.3 MiB'
    );
    expect(container.querySelector('dialog')?.textContent).toContain(
      '已选 1 项 · 共 7.3 MiB'
    );
  });
});
