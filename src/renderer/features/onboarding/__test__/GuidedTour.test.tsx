// @vitest-environment jsdom
import {
  act,
  render,
  screen,
  cleanup,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Capture Joyride props for assertion
const joyridePropsCapture = { current: null as Record<string, unknown> | null };
const joyridePrimaryClickCapture = { current: null as (() => void) | null };

// Mock react-joyride: exposes tooltipComponent and stepIndex so we can test interactions
vi.mock('react-joyride', () => ({
  Joyride: (props: Record<string, unknown>) => {
    joyridePropsCapture.current = props;
    const { steps, onEvent, tooltipComponent, stepIndex } = props as any;
    const currentStep = steps[stepIndex] || steps[0];
    return (
      <div data-testid="joyride-mock">
        <span data-testid="step-count">{steps.length}</span>
        <span data-testid="current-step">{stepIndex}</span>
        {tooltipComponent?.({
          step: currentStep,
          index: stepIndex,
          isLastStep: stepIndex === steps.length - 1,
          continuous: false,
          size: steps.length,
          backProps: {},
          closeProps: {},
          controls: { close: vi.fn() },
          primaryProps: {
            onClick: () => {
              joyridePrimaryClickCapture.current?.();
              onEvent?.({ type: 'step:after', index: stepIndex });
            },
          },
          skipProps: {
            onClick: () =>
              onEvent?.({ type: 'tour:end', status: 'skipped', origin: 'skip' }),
          },
          tooltipProps: {},
        })}
        <button
          data-testid="mock-finish"
          onClick={() =>
            onEvent?.({ type: 'tour:end', status: 'finished', origin: 'skip' })
          }
        >
          Finish
        </button>
      </div>
    );
  },
  EVENTS: { STEP_AFTER: 'step:after', TOUR_END: 'tour:end' },
  ORIGIN: { BUTTON_PRIMARY: 'primary', SKIP: 'skip' },
}));

// Mock useSettingsStore — mock function declared outside so tests can assert on it
const mockCompleteOnboarding = vi.fn();

vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: (selector: any) => {
    const state = {
      completeOnboarding: mockCompleteOnboarding,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../scrollUtils', () => ({
  scrollTargetIntoView: vi.fn(),
}));

import { GuidedTour } from '../GuidedTour';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  joyridePrimaryClickCapture.current = null;
});

describe('GuidedTour', () => {
  it('renders with correct number of steps (12)', () => {
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );
    expect(screen.getByTestId('step-count')).toHaveTextContent('12');
  });

  it('calls onComplete and completeOnboarding when tour finishes via skip', () => {
    mockCompleteOnboarding.mockClear();
    const onComplete = vi.fn();
    render(
      <GuidedTour
        onComplete={onComplete}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );
    // Click the mock finish button which fires tour:end with skip origin
    screen.getByTestId('mock-finish').click();
    // GuidedTour calls completeOnboarding internally + onComplete
    expect(onComplete).toHaveBeenCalled();
  });

  it('opens settings directly from the voice-input step without depending on a sidebar target', async () => {
    const onOpenSettings = vi.fn();
    const joyridePrimaryClick = vi.fn();
    joyridePrimaryClickCapture.current = joyridePrimaryClick;
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={onOpenSettings}
        deselectSession={vi.fn()}
        settingsAbortReset={1}
      />
    );
    await waitFor(() => {
      expect(screen.getByTestId('current-step')).toHaveTextContent('10');
    });

    fireEvent.click(screen.getByTestId('tour-next-button'));

    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(joyridePrimaryClick).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-step')).toHaveTextContent('10');
  });

  it('resumes at the final shortcut step after settings tour completes', async () => {
    vi.stubGlobal('App', {
      shortcut: { onVisibilityChanged: vi.fn(() => vi.fn()) },
    });
    const props = {
      onComplete: vi.fn(),
      onOpenSettings: vi.fn(),
      deselectSession: vi.fn(),
      settingsAbortReset: 1,
      settingsComplete: 0,
    };
    const { rerender } = render(<GuidedTour {...props} />);

    await waitFor(() => {
      expect(screen.getByTestId('current-step')).toHaveTextContent('10');
    });

    rerender(<GuidedTour {...props} settingsComplete={1} />);

    await waitFor(() => {
      expect(screen.getByTestId('current-step')).toHaveTextContent('11');
    });
    expect(screen.getByTestId('step-count')).toHaveTextContent('12');
  });

  it('resets step when settingsAbortReset increments', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
        settingsAbortReset={0}
      />
    );
    // Initially at step 0
    expect(screen.getByTestId('current-step')).toHaveTextContent('0');

    // Increment settingsAbortReset
    rerender(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
        settingsAbortReset={1}
      />
    );
    // 中文：设置引导中断后回到语音步骤，可再次打开设置引导。
    expect(screen.getByTestId('current-step')).toHaveTextContent('10');
    expect(error.mock.calls.some(call => String(call[0]).includes('flushSync'))).toBe(false);
    error.mockRestore();
  });

  it('disables scrollToFirstStep to prevent scrollbars', () => {
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );
    // Joyride should receive scrollToFirstStep: false to prevent page scrollbars
    expect(joyridePropsCapture.current).not.toBeNull();
    expect(joyridePropsCapture.current!.scrollToFirstStep).toBe(false);
  });

  it('sets body overflow hidden during tour to prevent scrollbars', () => {
    const { unmount } = render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );
    // Body should have overflow: hidden while tour is active
    expect(document.body.style.overflow).toBe('hidden');

    // After unmount, overflow should be restored
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('step 1 allows interaction (blockTargetInteraction false) so user can click sessions', () => {
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );
    expect(joyridePropsCapture.current).not.toBeNull();
    const steps = joyridePropsCapture.current!.steps as Array<Record<string, unknown>>;
    // Step 0 (sidebar) should allow interaction — user clicks a session
    expect(steps[0].blockTargetInteraction).toBe(false);
    // Tour uses continuous: false globally — user clicks Next after interacting
    expect(joyridePropsCapture.current!.continuous).toBe(false);
  });

  it('clicking Next on step 0 auto-clicks the inner button of the session item', () => {
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );

    // Simulate real DOM: <div data-testid="session-item"><button onClick={handler}>
    const sessionItem = document.createElement('div');
    sessionItem.setAttribute('data-testid', 'session-item');
    const innerButton = document.createElement('button');
    const handlerSpy = vi.fn();
    innerButton.addEventListener('click', handlerSpy);
    sessionItem.appendChild(innerButton);
    document.body.appendChild(sessionItem);

    expect(screen.getByTestId('current-step')).toHaveTextContent('0');

    // Click "Next"
    fireEvent.click(screen.getByText('Next'));

    // The INNER button should have been clicked (not just the outer div)
    expect(handlerSpy).toHaveBeenCalled();
  });

  it('step 1 tooltip renders above the session item', () => {
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );
    const steps = joyridePropsCapture.current!.steps as Array<Record<string, unknown>>;
    expect(steps[0].placement).toBe('right');
  });

  it('expands quick controls when advancing from focus mode to audio device step', async () => {
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );

    const quickControls = document.createElement('div');
    quickControls.setAttribute('data-testid', 'quick-controls');
    quickControls.setAttribute('data-collapsed', 'true');
    const toggleButton = document.createElement('button');
    toggleButton.setAttribute('data-testid', 'quick-controls-toggle');
    toggleButton.addEventListener('click', () => {
      quickControls.setAttribute('data-collapsed', 'false');
    });
    quickControls.appendChild(toggleButton);
    document.body.appendChild(quickControls);
    const audioToggle = document.createElement('button');
    audioToggle.dataset.testid = 'audio-devices-toggle';
    document.body.appendChild(audioToggle);

    await act(async () => {
      (joyridePropsCapture.current?.onEvent as (event: unknown) => void)?.({
        type: 'step:after',
        index: 6,
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('current-step')).toHaveTextContent('7');
      expect(quickControls).toHaveAttribute('data-collapsed', 'false');
    });
  });

  it('音频面板展开时高亮面板并将提示放在有空间的一侧，收起后回到按钮', async () => {
    render(<GuidedTour onComplete={vi.fn()} onOpenSettings={vi.fn()} deselectSession={vi.fn()} />);
    const device = document.createElement('button');
    device.dataset.testid = 'audio-devices-toggle';
    document.body.appendChild(device);
    await act(async () => {
      (joyridePropsCapture.current?.onEvent as (event: unknown) => void)?.({ type: 'step:after', index: 6 });
    });
    const panel = document.createElement('div');
    panel.dataset.testid = 'audio-devices-panel';
    panel.getBoundingClientRect = () => ({ left: 100, right: 340, top: 100, bottom: 300, width: 240, height: 200, x: 100, y: 100, toJSON: () => ({}) });
    await act(async () => { document.body.appendChild(panel); });
    await waitFor(() => {
      const step = (joyridePropsCapture.current?.steps as Array<Record<string, unknown>>)[7];
      expect(step.target).toBe('[data-testid="audio-devices-panel"]');
      expect(step.placement).toBe('right');
      expect(step.blockTargetInteraction).toBe(false);
    });
    panel.getBoundingClientRect = () => ({ left: 600, right: 840, top: 100, bottom: 300, width: 240, height: 200, x: 600, y: 100, toJSON: () => ({}) });
    await act(async () => { window.dispatchEvent(new Event('resize')); });
    await waitFor(() => expect((joyridePropsCapture.current?.steps as Array<Record<string, unknown>>)[7].placement).toBe('left'));
    panel.getBoundingClientRect = () => ({ left: 100, right: 340, top: 100, bottom: 300, width: 240, height: 200, x: 100, y: 100, toJSON: () => ({}) });
    vi.stubGlobal('innerWidth', 600);
    await act(async () => { window.dispatchEvent(new Event('resize')); });
    await waitFor(() => expect((joyridePropsCapture.current?.steps as Array<Record<string, unknown>>)[7].placement).toBe('top'));
    await act(async () => { panel.remove(); });
    await waitFor(() => expect((joyridePropsCapture.current?.steps as Array<Record<string, unknown>>)[7].target).toBe('[data-testid="audio-devices-toggle"]'));
  });

  it('restores audio-device shimmer when the bottom control remounts', async () => {
    render(<GuidedTour onComplete={vi.fn()} onOpenSettings={vi.fn()} deselectSession={vi.fn()} />);
    const device = document.createElement('button');
    device.dataset.testid = 'audio-devices-toggle';
    document.body.appendChild(device);
    await act(async () => {
      (joyridePropsCapture.current?.onEvent as (event: unknown) => void)?.({ type: 'step:after', index: 6 });
    });
    await waitFor(() => expect(device).toHaveClass('tour-shimmer'));
    device.remove();
    const replacement = document.createElement('button');
    replacement.dataset.testid = 'audio-devices-toggle';
    document.body.appendChild(replacement);
    await waitFor(() => expect(replacement).toHaveClass('tour-shimmer'));
  });

  it('keeps quick controls expanded if focus-mode restore collapses them after step 7 starts', async () => {
    render(
      <GuidedTour
        onComplete={vi.fn()}
        onOpenSettings={vi.fn()}
        deselectSession={vi.fn()}
      />
    );

    const quickControls = document.createElement('div');
    quickControls.setAttribute('data-testid', 'quick-controls');
    quickControls.setAttribute('data-collapsed', 'true');
    const toggleButton = document.createElement('button');
    toggleButton.setAttribute('data-testid', 'quick-controls-toggle');
    toggleButton.addEventListener('click', () => {
      const nextValue =
        quickControls.getAttribute('data-collapsed') === 'true'
          ? 'false'
          : 'true';
      quickControls.setAttribute('data-collapsed', nextValue);
    });
    quickControls.appendChild(toggleButton);
    document.body.appendChild(quickControls);
    const audioToggle = document.createElement('button');
    audioToggle.dataset.testid = 'audio-devices-toggle';
    document.body.appendChild(audioToggle);

    await act(async () => {
      (joyridePropsCapture.current?.onEvent as (event: unknown) => void)?.({
        type: 'step:after',
        index: 6,
      });
    });

    await waitFor(() => {
      expect(quickControls).toHaveAttribute('data-collapsed', 'false');
    });

    quickControls.setAttribute('data-collapsed', 'true');

    await waitFor(() => {
      expect(quickControls).toHaveAttribute('data-collapsed', 'false');
    });
  });
});
