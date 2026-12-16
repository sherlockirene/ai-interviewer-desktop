// InterviewReplayDetail 测试共享工具，集中管理 jsdom 生命周期和基础夹具。
import { act } from 'react';
import type * as React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach } from 'vitest';

import i18n from 'i18n/index';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { projectReplaySessionMetadata } from 'renderer/features/replay/model/replayOverlayViewModel';
import { InterviewReplayDetail } from '../InterviewReplayDetail';
import { createMockSession } from './interviewReplayDetailSessionTestUtils';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

export const findButtonByLabel = (
  container: HTMLElement,
  label: string
): HTMLButtonElement | null => {
  const buttons = Array.from(container.querySelectorAll('button'));
  for (const button of buttons) {
    const ariaLabel = button.getAttribute('aria-label');
    const title = button.getAttribute('title');
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
    if (title?.toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
    if (button.textContent?.trim().toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
  }
  return null;
};

export const renderDetail = (
  props: React.ComponentProps<typeof InterviewReplayDetail>
) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  mountedRoots.push(root);
  const overlayViewState = {
    ...props.overlayViewState,
    ...projectReplaySessionMetadata(props.session?.metadata),
  };
  act(() => {
    root.render(
      <MemoryRouter>
        <InterviewReplayDetail {...props} overlayViewState={overlayViewState} />
      </MemoryRouter>
    );
  });
  return { container, root };
};

export const clickButton = (container: HTMLElement, label: string) => {
  const button = findButtonByLabel(container, label);
  if (!button) {
    throw new Error(`Button not found: ${label}`);
  }
  act(() => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

export const baseViewState: InterviewViewState = {
  status: 'idle',
  stt: { status: 'listening' },
  ai: { status: 'idle' },
  pendingQuestion: {
    text: '请解释这个问题',
    source: 'stt',
    timestamp: 1,
  },
  cards: {
    all: [],
    activeCardId: null,
    totalCount: 0,
    hasMore: false,
  },
};

const ensureMockShortcut = () => {
  if (!(window as { App?: unknown }).App) {
    (window as unknown as Record<string, unknown>).App = {} as typeof window.App;
  }
  (window as { App?: { shortcut?: unknown } }).App = {
    ...(window as { App?: { shortcut?: unknown } }).App,
    shortcut: {
      getConfig: () =>
        Promise.resolve({ version: 1, lastModified: Date.now(), bindings: [] }),
      getDefaults: () =>
        Promise.resolve({ version: 1, lastModified: Date.now(), bindings: [] }),
      updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
      removeBinding: () =>
        Promise.resolve({
          config: { version: 1, lastModified: Date.now(), bindings: [] },
        }),
      resetDefaults: () =>
        Promise.resolve({ version: 1, lastModified: Date.now(), bindings: [] }),
      setContext: () => Promise.resolve(),
      validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
      onConfigChanged: () => () => undefined,
      onActionTriggered: () => () => undefined,
      onRegisterFailed: () => () => undefined,
    } as unknown as typeof window.App.shortcut,
  };
};

export const setupInterviewReplayDetailTestLifecycle = () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN');
    ensureMockShortcut();
  });

  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    (window as { App?: unknown }).App = undefined;
  });
};

export { createMockSession };
