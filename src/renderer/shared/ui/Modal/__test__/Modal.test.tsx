// @vitest-environment jsdom
// Tests for Modal interactions.
import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { Modal } from '../Modal';

const renderModal = (props: React.ComponentProps<typeof Modal>) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => {
    root.render(React.createElement(Modal, props));
  });
  return { container, root };
};

describe('Modal', () => {
  it('closes on Escape', () => {
    const onClose = vi.fn();
    renderModal({
      isOpen: true,
      title: 'Modal',
      ariaLabel: 'Modal dialog',
      closeLabel: 'Close',
      onClose,
      children: <div>Content</div>,
    });

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });

    expect(onClose).toHaveBeenCalled();
  });

  it('closes when clicking the close button', () => {
    const onClose = vi.fn();
    const { container } = renderModal({
      isOpen: true,
      title: 'Modal',
      ariaLabel: 'Modal dialog',
      closeLabel: 'Close',
      onClose,
      children: <div>Content</div>,
    });
    const closeButton = container.querySelector(
      'button[aria-label="Close"]'
    );
    if (!closeButton) {
      throw new Error('Close button not found');
    }
    act(() => {
      closeButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('uses a centered, bounded dialog layout', () => {
    const { container } = renderModal({
      isOpen: true,
      title: 'Modal',
      ariaLabel: 'Modal dialog',
      closeLabel: 'Close',
      onClose: vi.fn(),
      children: <div>Content</div>,
    });

    const dialog = container.querySelector('dialog');
    if (!dialog) {
      throw new Error('Dialog element not found');
    }
    expect(dialog.className).toContain('max-h-[85vh]');
    expect(dialog.className).not.toContain('h-full');
    expect(dialog.className).toContain('relative');
    expect(dialog.className).toContain('m-0');
  });

  it('窗口级挂载时将遮罩直接渲染到 document.body', () => {
    const { container } = renderModal({
      isOpen: true,
      title: 'Global modal',
      ariaLabel: 'Global modal dialog',
      closeLabel: 'Close',
      onClose: vi.fn(),
      children: <div data-global-modal-content>Content</div>,
      ...({ mountScope: 'window' } as Record<string, unknown>),
    });

    const content = document.body.querySelector('[data-global-modal-content]');
    const overlay = content?.closest('dialog')?.parentElement;
    expect(container.textContent).toBe('');
    expect(overlay?.parentElement).toBe(document.body);
  });

  it('存在 data-modal-mount 宿主时窗口级弹框改挂宿主内（视频舞台可测量）', () => {
    const host = document.createElement('div');
    host.setAttribute('data-modal-mount', '');
    document.body.appendChild(host);
    try {
      renderModal({
        isOpen: true,
        title: 'Hosted modal',
        ariaLabel: 'Hosted modal dialog',
        closeLabel: 'Close',
        onClose: vi.fn(),
        children: <div data-hosted-modal-content>Content</div>,
        ...({ mountScope: 'window' } as Record<string, unknown>),
      });

      const content = host.querySelector('[data-hosted-modal-content]');
      expect(content).toBeTruthy();
    } finally {
      host.remove();
    }
  });
});
