// Main onboarding flow extraction behavior tests.
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import {
  SettingsPageNavigationFrame,
  useSettingsPageReturn,
} from 'renderer/app/SettingsPageNavigationFrame';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MainOnboardingFlow } from '../MainOnboardingFlow.container';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];
const mockSetUsageMode = vi.fn();
const mockCloseOnboarding = vi.fn();
const mockCompleteOnboarding = vi.fn();

let mockUsageMode: 'server' | 'byok' | 'skipped' | null = null;
let mockDontShowOnStartup = false;

vi.mock('renderer/store/settings/useSettingsStore', () => {
  const useSettingsStore = (
    selector?: (state: Record<string, unknown>) => unknown
  ) => {
    const state = {
      usageMode: mockUsageMode,
      dontShowOnStartup: mockDontShowOnStartup,
      setUsageMode: mockSetUsageMode,
      closeOnboarding: mockCloseOnboarding,
      completeOnboarding: mockCompleteOnboarding,
      availableProvidersByDomain: { ai: [], embedding: [], stt: [] },
      providerSourceByDomain: {},
    };
    return selector ? selector(state) : state;
  };
  useSettingsStore.getState = () => ({
    closeOnboarding: mockCloseOnboarding,
  });
  return { useSettingsStore };
});

vi.mock('renderer/store/shortcut/shortcutCacheStore', () => ({
  useShortcutCacheStore: (
    selector?: (state: Record<string, unknown>) => unknown
  ) => {
    const state = { config: null };
    return selector ? selector(state) : state;
  },
}));

vi.mock('renderer/features/onboarding/ModeSelectModal', () => ({
  ModeSelectModal: ({
    onModeSelect,
    onSkip,
  }: {
    onModeSelect: (mode: 'server' | 'byok') => void;
    onSkip: () => void;
  }) => (
    <div data-testid="mode-select-modal">
      <button type="button" onClick={() => onModeSelect('server')}>
        server
      </button>
      <button type="button" onClick={onSkip}>
        skip
      </button>
    </div>
  ),
}));

vi.mock('renderer/features/onboarding/GuidedTour', () => ({
  GuidedTour: ({
    onOpenSettings,
    settingsAbortReset,
  }: {
    onOpenSettings: () => void;
    settingsAbortReset: number;
  }) => (
    <div data-testid="guided-tour" data-abort-count={settingsAbortReset}>
      <button type="button" onClick={onOpenSettings}>
        settings
      </button>
    </div>
  ),
}));

vi.mock('renderer/features/onboarding/SettingsPageTour', () => ({
  SettingsPageTour: ({ onSkip, onAbort }: { onSkip: () => void; onAbort: () => void }) => (
    <div data-testid="settings-page-tour">
      <button data-testid="settings-skip" onClick={onSkip}>skip</button>
      <button data-testid="settings-abort" onClick={onAbort}>abort</button>
    </div>
  ),
}));

vi.mock('renderer/shared/ui/ConfettiCanvas', () => ({
  ConfettiCanvas: () => <div data-testid="confetti-canvas" />,
}));

vi.mock('renderer/features/onboarding/DoodleArrow', () => ({
  DoodleArrow: () => <div data-testid="doodle-arrow" />,
}));

const renderFlow = (props?: {
  openSettings?: () => void;
  deselectSession?: () => void;
  onExitConfirmChange?: (visible: boolean) => void;
  onSettingsTourChange?: (active: boolean) => void;
  closeSettings?: () => void;
}) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  const openSettings = props?.openSettings ?? vi.fn();
  const deselectSession = props?.deselectSession ?? vi.fn();
  const onExitConfirmChange = props?.onExitConfirmChange ?? vi.fn();
  const onSettingsTourChange = props?.onSettingsTourChange ?? vi.fn();

  act(() => {
    root.render(
      <MainOnboardingFlow
        openSettings={openSettings}
        closeSettings={props?.closeSettings ?? vi.fn()}
        onTourRestart={vi.fn()}
        deselectSession={deselectSession}
        onExitConfirmChange={onExitConfirmChange}
        onSettingsTourChange={onSettingsTourChange}
      />
    );
  });

  return {
    container,
    openSettings,
    onSettingsTourChange,
  };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  mockUsageMode = null;
  mockDontShowOnStartup = false;
  mockSetUsageMode.mockReset();
  mockCloseOnboarding.mockReset();
  mockCompleteOnboarding.mockReset();
});

describe('MainOnboardingFlow', () => {
  it('ends both tours when skipping settings onboarding', () => {
    const { container } = renderFlow();
    act(() => container.querySelector<HTMLButtonElement>('button')?.click());
    mockUsageMode = 'server';
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="guided-tour"] button')?.click());
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="settings-skip"]')?.click());
    expect(mockCompleteOnboarding).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-testid="guided-tour"]')).toBeNull();
  });
  it('returns to the source and resumes once after settings target failure', () => {
    const closeSettings = vi.fn();
    const { container } = renderFlow({ closeSettings });
    act(() => container.querySelector<HTMLButtonElement>('button')?.click());
    mockUsageMode = 'server';
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="guided-tour"] button')?.click());
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="settings-abort"]')?.click());
    expect(closeSettings).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-testid="guided-tour"]')?.getAttribute('data-abort-count')).toBe('1');
  });
  it('ends the settings tour when returning through the page header', () => {
    const flowCloseSettings = vi.fn();
    mockSetUsageMode.mockImplementation(mode => {
      mockUsageMode = mode;
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    function Source() {
      const navigate = useNavigate();
      const closeSettings = useSettingsPageReturn();
      return (
        <MainOnboardingFlow
          openSettings={() => navigate('/settings')}
          closeSettings={() => {
            flowCloseSettings();
            closeSettings();
          }}
          deselectSession={vi.fn()}
        />
      );
    }
    function Destination() {
      const closeSettings = useSettingsPageReturn();
      return (
        <button type="button" data-testid="back" onClick={closeSettings}>
          返回
        </button>
      );
    }
    act(() =>
      root.render(
        <MemoryRouter>
          <Routes>
            <Route
              path="*"
              element={
                <SettingsPageNavigationFrame settings={<Destination />}>
                  <Route path="/" element={<Source />} />
                </SettingsPageNavigationFrame>
              }
            />
          </Routes>
        </MemoryRouter>
      )
    );
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="mode-select-modal"] button'
        )
        ?.click()
    );
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-testid="guided-tour"] button')
        ?.click()
    );
    expect(
      container.querySelector('[data-testid="settings-page-tour"]')
    ).not.toBeNull();
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-testid="back"]')
        ?.click()
    );
    expect(
      container.querySelector('[data-testid="settings-page-tour"]')
    ).toBeNull();
    expect(flowCloseSettings).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="guided-tour"]')?.getAttribute('data-abort-count')).toBe('1');
  });
  it('renders mode selection before usage mode is chosen', () => {
    const { container } = renderFlow();

    expect(
      container.querySelector('[data-testid="mode-select-modal"]')
    ).not.toBeNull();
  });

  it('starts guided tour after mode selection and opens the settings page', () => {
    const { container, openSettings, onSettingsTourChange } = renderFlow();

    act(() => {
      container.querySelector('button')?.click();
    });

    expect(mockSetUsageMode).toHaveBeenCalledWith('server');
    expect(
      container.querySelector('[data-testid="mode-select-modal"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="guided-tour"]')
    ).not.toBeNull();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="guided-tour"] button')
        ?.click();
    });

    expect(openSettings).toHaveBeenCalledOnce();
    expect(onSettingsTourChange).toHaveBeenLastCalledWith(true);
  });
});
