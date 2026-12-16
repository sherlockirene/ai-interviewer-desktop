// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { TeleprompterSettingsPopup } from '../TeleprompterSettingsPopup';

describe('TeleprompterSettingsPopup positioning', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  };

  it('clamps popup into viewport when trigger is near right edge', () => {
    const container = createContainer();
    const root = createRoot(container);

    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(700);

    act(() => {
      root.render(
        <TeleprompterSettingsPopup
          width={280}
          fontSize="base"
          lineHeight="comfortable"
          autoScroll={false}
          scrollSpeed={5}
          onWidthChange={vi.fn()}
          onFontSizeChange={vi.fn()}
          onLineHeightChange={vi.fn()}
          onAutoScrollChange={vi.fn()}
          onScrollSpeedChange={vi.fn()}
          repeatScroll={false}
          repeatDelay={3}
          onRepeatScrollChange={vi.fn()}
          onRepeatDelayChange={vi.fn()}
        />
      );
    });

    const trigger = document.querySelector(
      '[aria-label="Open Settings"]'
    ) as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    if (!trigger) {
      cleanup(container, root);
      return;
    }

    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
      x: 980,
      y: 18,
      width: 24,
      height: 24,
      top: 18,
      right: 1004,
      bottom: 42,
      left: 980,
      toJSON: () => ({}),
    });

    act(() => {
      fireEvent.click(trigger);
    });

    const popup = document.querySelector(
      '[data-teleprompter-settings-popup]'
    ) as HTMLDivElement;
    expect(popup).toBeTruthy();
    if (!popup) {
      cleanup(container, root);
      return;
    }

    // maxLeft = viewportWidth - popupWidth(256) - gap(8)
    expect(popup.style.left).toBe('736px');

    cleanup(container, root);
  });
});
