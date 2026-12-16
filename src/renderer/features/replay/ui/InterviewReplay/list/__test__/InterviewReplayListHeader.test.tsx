// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { UpdateState } from 'shared/update/types';

const { mockUseAppUpdateState } = vi.hoisted(() => {
  return {
    mockUseAppUpdateState: vi.fn<() => UpdateState>(() => ({
      status: 'available' as const,
      version: '0.0.1',
    })),
  };
});

vi.mock('renderer/features/interview/hooks/useAppUpdateState', () => ({
  useAppUpdateState: () => mockUseAppUpdateState(),
}));

vi.mock('renderer/shared/ui/shared/ui/surfaceStyles', () => ({
  UI_SURFACE: {
    surface1: 'bg-zinc-900/78',
    surface2: 'bg-zinc-800/72',
    textSecondary: 'text-zinc-400',
    textMuted: 'text-zinc-500',
    ring: 'ring-1 ring-white/10',
    shadow: 'shadow-xl',
  },
}));

vi.mock('renderer/features/interview/text/mainScreenText', () => ({
  MAIN_SCREEN_TEXT: {
    replayControls: {
      updateAvailable: 'Update Available',
      updateVersion: 'v{{version}}',
      updateReady: 'Update Ready',
      updatingUpdate: 'Updating...',
      installUpdate: 'Install Update',
      updateError: 'Update Failed',
      updateRetry: 'Retry',
      updateChecking: 'Checking...',
      updateDownload: 'Download Update',
      updateInstallHint: 'Install hint text',
    },
  },
}));

import { InterviewReplayListHeader } from '../InterviewReplayListHeader';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

const renderHeader = (
  props?: Partial<Parameters<typeof InterviewReplayListHeader>[0]>
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  const defaultProps: Parameters<typeof InterviewReplayListHeader>[0] = {
    isCollapsed: false,
    isBulkMode: false,
    expandLabel: 'Expand',
    collapseLabel: 'Collapse',
    createLabel: 'New',
    bulkToggleLabel: 'Bulk',
    onCollapse: vi.fn(),
    onExpand: vi.fn(),
    onCreateSession: vi.fn(),
    onToggleBulkMode: vi.fn(),
    ...props,
  };

  let instance: ReturnType<typeof InterviewReplayListHeader> | null = null;
  function Probe() {
    instance = InterviewReplayListHeader(defaultProps);
    return instance;
  }

  act(() => {
    root.render(<Probe />);
  });

  return {
    get instance() {
      return instance;
    },
    container,
  };
};

describe('InterviewReplayListHeader', () => {
  it('marks update modal overlay as no-drag so action buttons receive pointer events', () => {
    const { container } = renderHeader({
      updateBadge: {
        label: 'Update Available',
        ariaLabel: 'Install',
        onClick: vi.fn(),
        status: 'available',
      },
    });

    const badge = container.querySelector(
      'button[aria-label="Install"]'
    ) as HTMLButtonElement;

    act(() => {
      badge.click();
    });

    const dialog = document.querySelector('dialog[aria-label="Update progress"]');
    const overlay = dialog?.parentElement as HTMLElement | null;

    expect(overlay?.className).toContain('app-no-drag');
    expect(overlay?.getAttribute('style')).toContain(
      '-webkit-app-region: no-drag'
    );
    expect(overlay?.parentElement).toBe(document.body);
    expect(container.contains(overlay)).toBe(false);
  });

  it('marks update modal action buttons as no-drag click targets', () => {
    const { container } = renderHeader({
      updateBadge: {
        label: 'Update Available',
        ariaLabel: 'Install',
        onClick: vi.fn(),
        status: 'available',
      },
    });

    const badge = container.querySelector(
      'button[aria-label="Install"]'
    ) as HTMLButtonElement;

    act(() => {
      badge.click();
    });

    const downloadButton = Array.from(document.querySelectorAll('button')).find(
      button => button.textContent?.includes('Download Update')
    );

    expect(downloadButton?.className).toContain('app-no-drag');
    expect(downloadButton?.getAttribute('style')).toContain(
      '-webkit-app-region: no-drag'
    );
  });

  it('opens modal when badge is clicked but does not call badge onClick', () => {
    const badgeOnClick = vi.fn();
    const { container } = renderHeader({
      updateBadge: {
        label: 'Update Available',
        ariaLabel: 'Install',
        onClick: badgeOnClick,
        status: 'available',
      },
    });

    const badge = container.querySelector(
      'button[aria-label="Install"]'
    ) as HTMLButtonElement;
    expect(badge).not.toBeNull();

    act(() => {
      badge.click();
    });

    // Modal should be visible
    expect(
      document.querySelector('dialog[aria-label="Update progress"]')
    ).not.toBeNull();
    // But badge onClick should NOT have been called (decoupled from badge click)
    expect(badgeOnClick).not.toHaveBeenCalled();
  });

  it('calls badge onClick when modal Download button is clicked', () => {
    const badgeOnClick = vi.fn();
    const { container } = renderHeader({
      updateBadge: {
        label: 'Update Available — v0.0.1',
        ariaLabel: 'Install',
        onClick: badgeOnClick,
        status: 'available',
      },
    });

    // Open modal
    const badge = container.querySelector(
      'button[aria-label="Install"]'
    ) as HTMLButtonElement;
    act(() => {
      badge.click();
    });

    // Find and click the Download button in modal
    const downloadButton = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Download Update')
    ) as HTMLButtonElement;
    expect(downloadButton).not.toBeNull();

    act(() => {
      downloadButton.click();
    });

    // Badge onClick should be called from the modal button
    expect(badgeOnClick).toHaveBeenCalledTimes(1);
  });

  it('calls badge onClick when modal Install button is clicked for downloaded updates', () => {
    mockUseAppUpdateState.mockReturnValue({
      status: 'downloaded',
      version: '0.0.2',
    });
    const badgeOnClick = vi.fn();
    const { container } = renderHeader({
      updateBadge: {
        label: 'Update Ready - v0.0.2',
        ariaLabel: 'Install',
        onClick: badgeOnClick,
        status: 'downloaded',
      },
    });

    const badge = container.querySelector(
      'button[aria-label="Install"]'
    ) as HTMLButtonElement;
    act(() => {
      badge.click();
    });

    const installButton = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent?.includes('Install Update')
    ) as HTMLButtonElement;
    expect(installButton).not.toBeNull();

    act(() => {
      installButton.click();
    });

    expect(badgeOnClick).toHaveBeenCalledTimes(1);
  });
});
