// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from 'i18n';
import { ErrorBoundary } from '../ErrorBoundary';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';

describe('ErrorBoundary', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    // Suppress React error boundary console output in tests
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  it('renders children when no error occurs', () => {
    act(() => {
      root.render(
        <ErrorBoundary>
          <div>child content</div>
        </ErrorBoundary>
      );
    });

    expect(container.textContent).toContain('child content');
  });

  it('renders fallback UI when a child throws', () => {
    function ThrowingChild(): never {
      throw new Error('test error');
    }

    act(() => {
      root.render(
        <ErrorBoundary>
          <ThrowingChild />
        </ErrorBoundary>
      );
    });

    expect(container.textContent).toContain(i18n.t('errorBoundary.title', { ns: 'common' }));
    expect(container.textContent).not.toContain('child content');
  });

  it('emits fatal notification when notificationCenter is provided', () => {
    const mockNotify = vi.fn();
    const mockNotificationCenter = {
      notify: mockNotify,
    } as unknown as NotificationCenter;

    function ThrowingChild(): never {
      throw new Error('runtime crash');
    }

    act(() => {
      root.render(
        <ErrorBoundary notificationCenter={mockNotificationCenter}>
          <ThrowingChild />
        </ErrorBoundary>
      );
    });

    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'error',
        code: 'fatal_unknown',
        message: expect.stringContaining('runtime crash'),
      })
    );
  });

  it('does not emit notification when notificationCenter is not provided', () => {
    function ThrowingChild(): never {
      throw new Error('test error');
    }

    // Should not throw
    expect(() => {
      act(() => {
        root.render(
          <ErrorBoundary>
            <ThrowingChild />
          </ErrorBoundary>
        );
      });
    }).not.toThrow();

    expect(container.textContent).toContain(i18n.t('errorBoundary.title', { ns: 'common' }));
  });

  it('renders custom fallback when provided', () => {
    function ThrowingChild(): never {
      throw new Error('test error');
    }

    act(() => {
      root.render(
        <ErrorBoundary fallback={<div>custom fallback</div>}>
          <ThrowingChild />
        </ErrorBoundary>
      );
    });

    expect(container.textContent).toContain('custom fallback');
    expect(container.textContent).not.toContain(i18n.t('errorBoundary.title', { ns: 'common' }));
  });
});
