import { afterEach, beforeEach, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PendingQuestionPanel } from 'renderer/features/interview/ui';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import {
  __resetSttLevelTelemetryStoreForTests,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

// Mock screenshot API and localStorage
export const mockScreenshotSave = vi.fn();
export const mockLocalStorage: Storage = {
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
  key: vi.fn(() => null),
  length: 0,
} as unknown as Storage;

export function setupPendingQuestionPanelTestEnv() {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    // 中文：截图测试明确配置视觉模型，不靠“没有配置模型也允许发送图片”的旧默认。
    const credential = { secretsProfileId: 'default', credentialId: 'test-key' };
    useSettingsStore.getState().setCapabilityRoute(createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'fixture-vision', validation: 'valid', ...credential }));
    useSettingsStore.setState({ aiModelCapabilitiesBySource: { ollama: { byok: { [createCapabilityCredentialKey(credential)]: { 'fixture-vision': { inputModalities: ['text', 'image'] } } } } } });
    // Preserve jsdom Window methods while replacing renderer APIs for tests.
    const testWindow = (global as any).window;
    Object.defineProperty(testWindow, 'localStorage', {
      configurable: true,
      value: mockLocalStorage,
    });
    testWindow.__STT_WAVEFORM_RENDERER__ = 'dom' as const;
    testWindow.App = {
        ...testWindow.App,
        screenshot: {
          save: mockScreenshotSave,
          delete: vi.fn(),
          deleteSession: vi.fn(),
        },
        shortcut: {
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
        },
    };
    mockScreenshotSave.mockReset();
    mockScreenshotSave.mockResolvedValue({
      filename: 'screenshot-test.png',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    mountedRoots.length = 0;
    document.body.innerHTML = '';
    __resetSttLevelTelemetryStoreForTests();
  });
}

export function renderPanel(
  props: React.ComponentProps<typeof PendingQuestionPanel>
) {
  const container = document.createElement('div');
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(React.createElement(PendingQuestionPanel, props));
  });
  return { container, root };
}

export function getTextarea(container: HTMLElement): HTMLTextAreaElement {
  const textarea = container.querySelector('textarea');
  if (!textarea) {
    throw new Error('Textarea not found');
  }
  return textarea as HTMLTextAreaElement;
}

export function clickButton(container: HTMLElement, label: string) {
  // Use partial matching for aria-label (case-insensitive)
  const buttons = Array.from(container.querySelectorAll('button'));
  let target: HTMLButtonElement | undefined;
  for (const button of buttons) {
    const ariaLabel = button.getAttribute('aria-label');
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      target = button;
      break;
    }
  }
  if (!target) {
    console.log('Searching for:', label);
    console.log('Available buttons:', buttons.map(b => ({
      ariaLabel: b.getAttribute('aria-label'),
      textContent: b.textContent?.trim().slice(0, 50)
    })));
    throw new Error(`Button not found: ${label}`);
  }
  act(() => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

// Helper function to find a button by partial label match (checks aria-label first, then textContent)
export function findButtonByLabel(container: HTMLElement, label: string): HTMLButtonElement | null {
  const buttons = Array.from(container.querySelectorAll('button'));
  for (const button of buttons) {
    const ariaLabel = button.getAttribute('aria-label');
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
    // Fallback to textContent for buttons without aria-label
    if (button.textContent?.trim().toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
  }
  return null;
}

export function dispatchKey(element: HTMLElement, key: string) {
  act(() => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

export async function flushEffects() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
}

export function setGlobalScrollHeight(value: number) {
  Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', {
    configurable: true,
    get: () => value,
  });
};

export function changeTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  act(() => {
    textarea.value = value;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
  });
};
