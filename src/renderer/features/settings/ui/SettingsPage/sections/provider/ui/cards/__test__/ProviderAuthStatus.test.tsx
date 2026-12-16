// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import {
  ProviderAuthStatus,
  type ProviderAuthStatusProps,
} from '../ProviderAuthStatus';

/** 中文：构造纯展示组件的最小输入，避免测试接入权限 API。 */
const createProps = (
  overrides: Partial<ProviderAuthStatusProps> = {}
): ProviderAuthStatusProps => ({
  isAuthorized: false,
  statusLabel: 'Denied',
  action: 'open_settings',
  actionLabel: 'Open System Settings',
  detailMessage: 'Speech permission was denied. Open System Settings.',
  onAction: vi.fn(),
  detailsLabel: 'macOS authorization status',
  ...overrides,
});

const renderStatus = (props: ProviderAuthStatusProps) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(<ProviderAuthStatus {...props} />);
  });

  return {
    container,
    root,
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      document.body.removeChild(container);
    },
  };
};

describe('ProviderAuthStatus', () => {
  it('keeps authorized state on one compact status line', () => {
    const view = renderStatus(
      createProps({
        isAuthorized: true,
        statusLabel: 'Authorized',
        action: 'none',
        actionLabel: null,
        detailMessage: null,
      })
    );

    expect(view.container.querySelector('[data-testid="provider-auth-status"]'))
      .not.toBeNull();
    expect(view.container.textContent).toContain('Authorized');
    expect(
      view.container.querySelector('[data-testid="provider-auth-details"]')
    ).toBeNull();
    expect(
      view.container.querySelector('[data-testid="provider-auth-action"]')
    ).toBeNull();

    view.cleanup();
  });

  it('keeps denied explanation collapsed until the user opens it', () => {
    const onAction = vi.fn();
    const view = renderStatus(createProps({ onAction }));

    const detailsToggle = view.container.querySelector(
      '[data-testid="provider-auth-details-toggle"]'
    );
    const action = view.container.querySelector(
      '[data-testid="provider-auth-action"]'
    );

    expect(detailsToggle).not.toBeNull();
    expect(
      view.container.querySelector('[data-testid="provider-auth-details"]')
    ).toBeNull();
    expect(action?.textContent).toBe('Open System Settings');

    act(() => {
      fireEvent.click(action as HTMLButtonElement);
    });
    expect(onAction).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.click(detailsToggle as HTMLButtonElement);
    });
    expect(
      view.container.querySelector('[data-testid="provider-auth-details"]')
    ).not.toBeNull();
    expect(detailsToggle?.getAttribute('aria-expanded')).toBe('true');

    view.cleanup();
  });

  it('renders check action for unknown status without changing the action contract', () => {
    const onAction = vi.fn();
    const view = renderStatus(
      createProps({
        statusLabel: 'Unknown',
        action: 'check',
        actionLabel: 'Check permission',
        detailMessage: 'Speech permission status could not be read.',
        onAction,
      })
    );

    const action = view.container.querySelector(
      '[data-testid="provider-auth-action"]'
    );
    expect(action?.textContent).toBe('Check permission');

    act(() => {
      fireEvent.click(action as HTMLButtonElement);
    });
    expect(onAction).toHaveBeenCalledTimes(1);

    view.cleanup();
  });
});
