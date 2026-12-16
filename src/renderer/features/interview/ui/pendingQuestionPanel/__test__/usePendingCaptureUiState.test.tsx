// @vitest-environment jsdom
// Unit tests for pending capture UI state hook.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { usePendingCaptureUiState } from '../usePendingCaptureUiState';

type HookInput = Parameters<typeof usePendingCaptureUiState>[0];
type HookSnapshot = ReturnType<typeof usePendingCaptureUiState> | null;

let latestSnapshot: HookSnapshot = null;
let activeRoot: ReturnType<typeof createRoot> | null = null;

const HookProbe = (props: HookInput) => {
  latestSnapshot = usePendingCaptureUiState(props);
  return null;
};

const renderProbe = (props: HookInput) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  activeRoot = root;
  act(() => {
    root.render(React.createElement(HookProbe, props));
  });
  return {
    rerender: (nextProps: HookInput) => {
      act(() => {
        root.render(React.createElement(HookProbe, nextProps));
      });
    },
  };
};

afterEach(() => {
  if (activeRoot) {
    act(() => {
      activeRoot?.unmount();
    });
    activeRoot = null;
  }
  latestSnapshot = null;
});

describe('usePendingCaptureUiState', () => {
  it('resets details visibility when capture panel gets hidden', () => {
    const probe = renderProbe({
      sttState: 'capturing',
      effectiveCaptureBufferedSec: 12,
      showCapturePanel: true,
      previewPlayable: true,
    });
    const first = latestSnapshot;
    if (!first) {
      throw new Error('Snapshot missing');
    }
    act(() => {
      first.handleToggleDetails();
    });
    const expanded = latestSnapshot;
    if (!expanded) {
      throw new Error('Expanded snapshot missing');
    }
    expect(expanded.detailsExpanded).toBe(true);

    probe.rerender({
      sttState: 'idle',
      effectiveCaptureBufferedSec: 0,
      showCapturePanel: false,
      previewPlayable: false,
    });
    const hidden = latestSnapshot;
    if (!hidden) {
      throw new Error('Hidden snapshot missing');
    }
    expect(hidden.detailsExpanded).toBe(false);
  });

  it('pauses preview when committing and forwarding commit action', () => {
    const onPreviewAudio = vi.fn();
    const onCommitWindow = vi.fn();
    renderProbe({
      sttState: 'capturing',
      effectiveCaptureBufferedSec: 12,
      showCapturePanel: true,
      previewPlayable: true,
      onPreviewAudio,
      onCommitWindow,
    });
    const snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Snapshot missing');
    }
    act(() => {
      snapshot.handlePreviewPlayToggle();
    });
    const playingSnapshot = latestSnapshot;
    if (!playingSnapshot) {
      throw new Error('Playing snapshot missing');
    }
    act(() => {
      playingSnapshot.handleCommitWindow();
    });
    expect(onCommitWindow).toHaveBeenCalledTimes(1);
    expect(onPreviewAudio).toHaveBeenCalledWith({ mode: 'pause' });
  });

  it('does not request preview pause when preview was never started', () => {
    const onPreviewAudio = vi.fn();
    renderProbe({
      sttState: 'capturing',
      effectiveCaptureBufferedSec: 12,
      showCapturePanel: true,
      previewPlayable: false,
      onPreviewAudio,
    });
    const snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Snapshot missing');
    }

    act(() => {
      snapshot.pausePreviewPlayback();
    });

    expect(onPreviewAudio).not.toHaveBeenCalled();
  });
});
