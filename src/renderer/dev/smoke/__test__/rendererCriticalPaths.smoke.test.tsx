// @vitest-environment jsdom
// Smoke coverage for renderer critical user flows.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { InterviewReplayDetail } from 'renderer/features/interview/ui';
import { InterviewOverlay } from 'renderer/features/interview/ui/InterviewOverlay';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import {
  SettingsPage,
  type SettingsPageProps,
} from 'renderer/features/settings';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { MainPageContainer } from 'renderer/pages/MainPage.container';

vi.mock('renderer/features/interview', () => ({
  InterviewContainer: () => (
    <div data-testid="smoke-main-interview-entry">Interview Entry</div>
  ),
}));

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

// Helper function to find a button by partial label match (checks aria-label first, then textContent)
const findButtonByLabel = (
  container: HTMLElement,
  label: string
): HTMLButtonElement | null => {
  const buttons = Array.from(container.querySelectorAll('button'));
  for (const button of buttons) {
    const ariaLabel = button.getAttribute('aria-label');
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
    if (
      button.textContent?.trim().toLowerCase().includes(label.toLowerCase())
    ) {
      return button;
    }
  }
  return null;
};

// Helper function to find an input by partial aria-label match
const findInputByAriaLabel = (
  container: HTMLElement,
  label: string
): HTMLInputElement | null => {
  const inputs = Array.from(container.querySelectorAll('input'));
  for (const input of inputs) {
    const ariaLabel = input.getAttribute('aria-label');
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      return input;
    }
  }
  return null;
};

beforeEach(() => {
  if (!window.App) {
    (window as unknown as Record<string, unknown>).App =
      {} as typeof window.App;
  }
  window.App.shortcut = {
    getConfig: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    getDefaults: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
    removeBinding: () =>
      Promise.resolve({
        config: { version: 1, bindings: [], lastModified: 0 },
      }),
    resetDefaults: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    setContext: () => Promise.resolve(),
    validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
    onConfigChanged: () => () => undefined,
    onActionTriggered: () => () => undefined,
    onRegisterFailed: () => () => undefined,
  } as unknown as typeof window.App.shortcut;
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

const createBaseSettingsProps = (): SettingsPageProps => ({
  longTermMemoryEnabled: false,
  autoSendEnabled: false,
  activeAiProvider: null,
  availableAiProviders: [],
  providerLastValidatedAt: {
    openai: null,
    claude: null,
    aliyun: null,
    ollama: null,
  },
  sttAvailableProviders: [],
  sttLastValidatedAt: { macos: null, openai: null, 'tencent-asr': null },
  sttAutoCommitSilenceMs: 900,
  sttAutoCommitMinChars: 6,
  questionFormatStrategy: 'basic',
  overlayOpacity: 85,
  alwaysOnTop: false,
  hotkeyHint: 'Shift + Cmd + O',
  aiRequestTimeoutMs: 2000,
  shortTermMemoryEnabled: false,
  shortTermMemoryCount: 3,
  longTermMemoryTopK: 3,
  knowledgeBases: [],
  systemPrompt: 'Default system prompt',
  onToggleLongTermMemory: () => undefined,
  onToggleAutoSend: () => undefined,
  onAiProviderChange: () => undefined,
  onSttProviderRemove: () => undefined,
  onSttAutoCommitSilenceMsChange: () => undefined,
  onSttAutoCommitMinCharsChange: () => undefined,
  onQuestionFormatStrategyChange: () => undefined,
  aiModelOptions: { openai: [], claude: [], aliyun: [], ollama: [] },
  aiSelectedModels: { openai: '', claude: '', aliyun: '', ollama: '' },
  aiProviderErrors: { openai: null, claude: null, aliyun: null, ollama: null },
  onAiModelSelect: () => undefined,
  embeddingAvailableProviders: [],
  activeEmbeddingProvider: null,
  embeddingProviderLastValidatedAt: { ollama: null },
  embeddingModelOptions: { ollama: [] },
  embeddingSelectedModels: { ollama: '' },
  embeddingProviderErrors: { ollama: null },
  onEmbeddingModelSelect: () => undefined,
  onEmbeddingProviderChange: () => undefined,
  onAvailableProviderRemove: () => undefined,
  onOverlayOpacityChange: () => undefined,
  onToggleAlwaysOnTop: () => undefined,
  onAiRequestTimeoutMsChange: () => undefined,
  onToggleShortTermMemory: () => undefined,
  onShortTermMemoryCountChange: () => undefined,
  onLongTermMemoryTopKChange: () => undefined,
  onToggleKnowledgeBaseSearch: () => undefined,
  onRemoveKnowledgeBase: () => undefined,
  onUpdateKnowledgeBaseName: () => undefined,
  onImportKnowledgeBaseFiles: () => undefined,
  onSystemPromptChange: () => undefined,
});

const createOverlayState = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle', questionDisplayMode: 'raw' },
  ai: { status: 'idle' },
  cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
});

describe('renderer critical smoke flows', () => {
  it('1) renders app entry into main interview container', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<MainPageContainer />);
    });

    expect(
      container.querySelector('[data-testid="smoke-main-interview-entry"]')
    ).not.toBeNull();
  });

  it('2) opens Settings provider and behavior sections through category navigation', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    act(() =>
      root.render(
        <MemoryRouter>
          <SettingsPage {...createBaseSettingsProps()} />
        </MemoryRouter>
      )
    );
    // 中文：默认不铺开所有设置，必须仍能通过分类访问各项配置。
    expect(container.textContent).not.toContain(
      SETTINGS_PAGE_TEXT.providerSettings.heading
    );
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="settings-section-nav-provider"]'
        )
        ?.click()
    );
    expect(container.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.heading
    );
    expect(container.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.addByokHeading
    );
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="settings-section-nav-behavior"]'
        )
        ?.click()
    );
    expect(container.textContent).toContain(
      SETTINGS_PAGE_TEXT.progressive.voiceHeading
    );
  });

  it('3) handles STT start/stop toggles from pending toolbar', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const onUserAction = vi.fn();
    const viewState = createOverlayState();

    await act(async () => {
      root.render(
        <InterviewOverlay
          viewState={viewState}
          isAlwaysOnTop={false}
          onUserAction={onUserAction}
        />
      );
    });
    const startButton = findButtonByLabel(container, 'Start STT');
    if (!startButton) {
      throw new Error('STT start button not found');
    }
    await act(async () => {
      startButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const listeningViewState: InterviewViewState = {
      ...viewState,
      stt: { status: 'listening' },
    };
    await act(async () => {
      root.render(
        <InterviewOverlay
          viewState={listeningViewState}
          isAlwaysOnTop={false}
          onUserAction={onUserAction}
        />
      );
    });
    const stopButton = findButtonByLabel(container, 'Stop STT');
    if (!stopButton) {
      throw new Error('STT stop button not found');
    }
    await act(async () => {
      stopButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(onUserAction).toHaveBeenCalledWith({ type: 'STT_STOP' });
  });

  it('4) supports commit window action path from pending capture panel', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const onUserAction = vi.fn();
    const viewState = createOverlayState();
    viewState.stt = {
      status: 'listening',
      windowBufferedSec: 8,
      windowDurationSec: 60,
    };
    viewState.pendingQuestion = {
      text: 'Question from sentence window',
      source: 'stt',
      timestamp: Date.now(),
    };

    await act(async () => {
      root.render(
        <InterviewOverlay
          viewState={viewState}
          isAlwaysOnTop={false}
          sttAudioLevel={0.4}
          onUserAction={onUserAction}
        />
      );
    });

    const sendButton = findButtonByLabel(container, 'Commit');
    if (!sendButton) {
      throw new Error('Capture send button not found');
    }
    await act(async () => {
      sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // Note: "Commit and send" now triggers the full send flow (ACCEPT_PENDING_QUESTION + AI_REQUEST_ANSWER)
    // The commit is implicit in the accept action, not a separate STT_WINDOW_COMMIT action
    expect(onUserAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'ACCEPT_PENDING_QUESTION',
      })
    );
    expect(onUserAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'AI_REQUEST_ANSWER',
      })
    );
  });

  it('5) opens replay list and detail layout via fixture', () => {
    const listHtml = renderToString(
      <InterviewReplayList
        sessions={[
          {
            id: 'session-1',
            title: 'Interview A',
            description: '',
            interviewer: 'Alex',
            startedAt: 1,
            endedAt: null,
            tags: [],
            metadata: {},
          },
        ]}
        selectedSessionId="session-1"
        query=""
        onQueryChange={() => undefined}
        isCollapsed={false}
        onCollapse={() => undefined}
        onExpand={() => undefined}
        onCreateSession={() => undefined}
        navItems={[{ id: 'settings', label: 'Settings' }]}
        onNavSelect={() => undefined}
        isBulkMode={false}
        selectedSessionIds={[]}
        pendingDeleteIds={[]}
        openMenuSessionId={null}
        onToggleBulkMode={() => undefined}
        onToggleSessionSelection={() => undefined}
        onSelectAllSessions={() => undefined}
        onClearSelection={() => undefined}
        onOpenMenu={() => undefined}
        onCloseMenu={() => undefined}
        onRequestDelete={() => undefined}
        onConfirmDelete={() => undefined}
        onCancelDelete={() => undefined}
        onSelectSession={() => undefined}
        onLoadMoreSessions={() => undefined}
        onRetryLoadSessions={() => undefined}
        sessionsHasMore={false}
        sessionsStatus="idle"
      />
    );

    const detailHtml = renderToString(
      <InterviewReplayDetail
        session={null}
        overlayViewState={createOverlayState()}
        isAlwaysOnTop={false}
        showOverlayWhenEmpty={true}
        pendingSttState="idle"
        pendingPartialTranscript={null}
        pendingFinalTranscript={null}
        cardQuery=""
        onCardQueryChange={() => undefined}
        onOverlayAction={() => undefined}
        onResetTranscript={() => undefined}
        onUndoSttAppend={() => undefined}
        onUpdateSession={() => undefined}
      />
    );

    expect(listHtml).toContain('session-1');
    expect(detailHtml).toContain('data-testid="replay-scroll-area"');
    // Pending panel is now rendered in MainScreenShell, not InterviewReplayDetail
    // expect(detailHtml).toContain('data-testid="replay-pending-panel"');
  });
});
