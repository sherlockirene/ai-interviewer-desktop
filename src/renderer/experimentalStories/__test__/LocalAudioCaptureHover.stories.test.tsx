// @vitest-environment jsdom
// 中文：确保实验场景使用正式共享控件提供的连续 hover 桥接区。
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalAudioCaptureHoverPreview } from '../LocalAudioCaptureHover.stories';

const roots: Root[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

describe('己方音频设备 hover 实验', () => {
  it('捕获按钮仍只切换捕获状态', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(<LocalAudioCaptureHoverPreview />));

    const panel = document.body.querySelector<HTMLElement>(
      '[data-testid="local-audio-device-panel"]'
    );
    expect(panel?.className).toContain('pb-2');
    expect(panel?.firstElementChild?.className).toContain('rounded-md border');

    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="local-audio-capture-toggle"]'
    );
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(container.textContent).toContain('捕获已关闭');

    act(() => toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true })));

    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(container.textContent).toContain('捕获已开启');
  });
});
