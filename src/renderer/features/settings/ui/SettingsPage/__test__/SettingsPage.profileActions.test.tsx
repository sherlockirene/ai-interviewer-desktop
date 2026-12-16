// Ensures SettingsPage forwards BYOK profile actions to provider section.
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SettingsPage } from '..';
import type { SettingsPageProps } from '../types/SettingsPage.types';
import {
  createEmptyAiModelOptions,
  createEmptyAiSelectedModels,
  createEmptyAiProviderErrors,
} from 'renderer/features/settings/__fixtures__/providerFixtures';

// Mock shortcut API to prevent errors when ShortcutSettingsView mounts
beforeEach(() => {
  if (!window.App) {
    (window as unknown as Record<string, unknown>).App = {} as typeof window.App;
  }
  window.App.shortcut = {
    getConfig: () => Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    getDefaults: () => Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
    removeBinding: () => Promise.resolve({ config: { version: 1, bindings: [], lastModified: 0 } }),
    resetDefaults: () => Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    setContext: () => Promise.resolve(),
    validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
    onConfigChanged: () => () => undefined,
    onActionTriggered: () => () => undefined,
    onRegisterFailed: () => () => undefined,
  } as unknown as typeof window.App.shortcut;
});

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const createProps = (): SettingsPageProps => ({
  longTermMemoryEnabled: false,
  autoSendEnabled: false,
  activeAiProvider: 'openai',
  availableAiProviders: ['openai'],
  providerLastValidatedAt: { openai: null, claude: null, aliyun: null, ollama: null },
  sttAvailableProviders: ['macos'],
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
  aiModelOptions: createEmptyAiModelOptions(),
  aiSelectedModels: createEmptyAiSelectedModels(),
  aiProviderErrors: createEmptyAiProviderErrors(),
  byokProfiles: ['default'],
  byokActiveProfileId: 'default',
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

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('SettingsPage profile actions forwarding', () => {
  it('forwards create profile callback to provider section', async () => {
    const onByokProfileCreate = vi.fn();
    const props = createProps();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <SettingsPage
            {...props}
            initialSectionId="provider"
            onByokProfileCreate={onByokProfileCreate}
          />
        </MemoryRouter>
      );
    });

    act(() => container.querySelector<HTMLButtonElement>('.settings-credential-manager-toggle')?.click());
    const createButton = document.querySelector(
      'button[data-testid="byok-profile-create"]'
    );
    if (!createButton) {
      throw new Error('Create profile button not found');
    }
    await act(async () => {
      createButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    const input = document.querySelector(
      'input[data-testid="byok-profile-input"]'
    ) as HTMLInputElement | null;
    const saveButton = document.querySelector(
      'button[data-testid="byok-profile-save"]'
    );
    if (!input || !saveButton) {
      throw new Error('Profile create controls not found');
    }
    await act(async () => {
      input.value = 'team';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      saveButton.dispatchEvent(new Event('click', { bubbles: true }));
    });

    expect(onByokProfileCreate).toHaveBeenCalledWith('team');
  });

  it('forwards stt tuning switch changes to SettingsPageSections', async () => {
    const onSttTuningConfigChange = vi.fn();
    const props = createProps();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <SettingsPage
            {...props}
            sttAvailableProviders={['tencent-asr']}
            initialSectionId="behavior"
            sttSessionMode="sentence_window_commit"
            sttTuningConfig={{
              energyGateEnabled: true,
              windowingEnabled: true,
              sileroRefineEnabled: true,
              captureWindowSec: 60,
              rightEdgeProtectionSec: 1.2,
              preRollMs: 200,
              hangoverMs: 240,
              mergeGapMs: 220,
              minSpeechMs: 300,
              eventDrivenEnabled: true,
              adaptiveGateEnabled: true,
              sendRefineWaitMs: 450,
              fallbackIntervalSec: 4,
              refineSliceSec: 5,
              minUnrefinedSec: 1.5,
              maxQueuePending: 24,
              degradeFailThreshold: 3,
              recoverProbeSec: 30,
              patchHighlightMs: 900,
              showRefineDiagnostics: false,
            }}
            onSttTuningConfigChange={onSttTuningConfigChange}
          />
        </MemoryRouter>
      );
    });

    const tuningLabel = Array.from(container.querySelectorAll('label')).find(
      item => item.textContent?.toLowerCase().includes('show refine diagnostics')
    );

    const checkbox = tuningLabel?.querySelector(
      'input[type="checkbox"]'
    ) as HTMLInputElement | null;
    if (!checkbox) {
      throw new Error('Show refine diagnostics switch not found');
    }

    await act(async () => {
      checkbox.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onSttTuningConfigChange).toHaveBeenCalledWith({
      showRefineDiagnostics: true,
    });
  });

  it('forwards stt tuning preset selection callback to sections', async () => {
    const onSttTuningPresetSelectionChange = vi.fn();
    const props = createProps();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <SettingsPage
            {...props}
            sttAvailableProviders={['tencent-asr']}
            initialSectionId="behavior"
            sttSessionMode="sentence_window_commit"
            sttTuningPresetSelection="balanced"
            onSttTuningPresetSelectionChange={
              onSttTuningPresetSelectionChange
            }
          />
        </MemoryRouter>
      );
    });

    const noisyRoomButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Noisy Room'
    );
    if (!noisyRoomButton) {
      throw new Error('Noisy Room preset button not found');
    }

    await act(async () => {
      noisyRoomButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onSttTuningPresetSelectionChange).toHaveBeenCalledWith(
      'noisy-room'
    );
  });
});
