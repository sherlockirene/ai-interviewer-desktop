// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const renderStats = vi.hoisted(() => ({ pendingPanel: 0 }));

vi.mock('renderer/features/interview/ui/PendingQuestionPanel', () => ({
  PendingQuestionPanel: () => {
    renderStats.pendingPanel += 1;
    return <div data-testid="pending-panel-mock" />;
  },
}));

import { MainPendingQuestionBridge } from '../MainPendingQuestionBridge.container';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

const createProps = (): ComponentProps<typeof MainPendingQuestionBridge> => ({
  overlayViewState: {
    status: 'idle',
    stt: { status: 'idle' },
    ai: { status: 'generating' },
    pendingQuestion: { text: '当前问题', source: 'user', timestamp: 1 },
    cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
  },
  runtimeViewState: {
    status: 'idle',
    stt: { status: 'idle' },
    ai: { status: 'idle' },
  },
  selectedSessionId: 'session-1',
  pendingSttState: 'idle' as const,
  sttSentenceWindowSec: 60,
  sttServiceCapability: { maxWindowSec: 60 },
  sttProvider: undefined,
  sttControlEnabled: true,
  sttControlHint: '',
  localAudioCaptureEnabled: false,
  localAudioDeviceId: null,
  localAudioInputDetected: false,
  remoteAudioDeviceId: null,
  localAudioDevices: [],
  onLocalAudioCaptureEnabledChange: vi.fn(),
  onLocalAudioDeviceChange: vi.fn(),
  onCreateSession: vi.fn().mockResolvedValue('session-1'),
  onOverlayAction: vi.fn().mockResolvedValue(undefined),
  onRuntimeAction: vi.fn(),
  onToggleStt: vi.fn(),
  onCaptureScreenshot: vi.fn(),
  onUndoSttAppend: vi.fn(),
  onResetTranscript: vi.fn(),
} as unknown as ComponentProps<typeof MainPendingQuestionBridge>);

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  renderStats.pendingPanel = 0;
  document.body.innerHTML = '';
});

describe('MainPendingQuestionBridge render isolation', () => {
  it('does not rerender the pending panel when only unrelated AI snapshot changes', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const props = createProps();

    act(() => {
      root.render(<MainPendingQuestionBridge {...props} />);
    });

    const nextProps: ComponentProps<typeof MainPendingQuestionBridge> = {
      ...props,
      overlayViewState: {
        ...props.overlayViewState,
        ai: { status: 'generating', rawText: '新的回答增量' } as never,
      },
    };
    act(() => {
      root.render(<MainPendingQuestionBridge {...nextProps} />);
    });

    expect(renderStats.pendingPanel).toBe(1);
  });
});
