import i18n from 'i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EVENTS, Joyride, ORIGIN } from 'react-joyride';
import type { EventData, Options, TooltipRenderProps } from 'react-joyride';

import { JOYRIDE_OPTIONS, JOYRIDE_STYLES } from './joyrideStyles';
import { scrollTargetIntoView } from './scrollUtils';
import { TOUR_TEXT } from './text/tourText';
import { getShimmerTargets, getTourSteps } from './tourSteps';
import { useTooltipNudge } from './useTooltipNudge';
import './tourShimmer.css';

interface GuidedTourProps {
  /** 中文：主引导结束后展示完成确认。 */
  onComplete: () => void;
  /** 中文：设置步骤打开整页设置，主引导暂停。 */
  onOpenSettings: () => void;
  /** 中文：开始主引导时取消当前会话选择。 */
  deselectSession: () => void;
  /** 中文：每次设置引导中断递增，回到语音步骤并重新定位浮层。 */
  settingsAbortReset?: number;
  /** 中文：每次设置引导完成递增，推进至快捷键步骤。 */
  settingsComplete?: number;
  /** 中文：设置子引导显示时暂停主浮层。 */
  paused?: boolean;
  /** 中文：窗口显示快捷键的键帽文本。 */
  shortcutLabelParts?: string[];
  /** 中文：视图模式快捷键的键帽文本。 */
  viewModeShortcutParts?: string[];
  /** 中文：平台标识，用于快捷键分隔符展示。 */
  platform?: string;
}

/**
 * Custom tooltip that validates each transition before advancing the tour.
 */
function TourTooltip({
  step,
  index,
  isLastStep: _isLastStep,
  continuous: _continuous,
  size: _size,
  backProps,
  closeProps: _closeProps,
  controls,
  primaryProps,
  skipProps,
  tooltipProps,
  onPrev,
  onBeforeNext,
  validationMessage,
  totalSteps,
  hotkeyPhase,
  shortcutLabelParts,
  viewModeShortcutParts,
  platform,
}: TooltipRenderProps & {
  onPrev: () => void;
  /** 中文：推进下一步前执行目标校验或设置导航；参数为当前步骤索引。 */
  onBeforeNext: (stepIndex: number) => boolean;
  validationMessage: string | null;
  totalSteps: number;
  hotkeyPhase?: 'idle' | 'hidden' | 'done';
  shortcutLabelParts?: string[];
  viewModeShortcutParts?: string[];
  platform?: string;
}) {
  const isViewModeStep = index === 3;
  const isHotkeyStep = index === 11;

  useTooltipNudge();

  const rawContent = typeof step.content === 'string' ? step.content : '';

  return (
    <div
      className="rounded-xl bg-[var(--ui-surface-popover)] p-5 shadow-[var(--ui-panel-shadow)] max-w-sm"
      {...tooltipProps}
    >
      {step.title && (
        <h3 className="text-base font-semibold text-[var(--ui-text-primary)] mb-2">
          {step.title}
        </h3>
      )}
      <div className="text-sm text-[var(--ui-text-primary)] leading-relaxed mb-4">
        {rawContent}
      </div>
      {isViewModeStep &&
        viewModeShortcutParts &&
        viewModeShortcutParts.length > 0 && (
          <div
            className="flex items-center justify-center gap-2 mt-4 mb-6"
            data-testid="tour-viewmode-badge"
          >
            {viewModeShortcutParts.map((part, i) => {
              const isMac = (platform ?? 'darwin') === 'darwin';
              return (
                <span key={part} className="inline-flex items-center">
                  {i > 0 && !isMac && (
                    <span className="text-[var(--ui-text-subtle)] text-xs mx-1">
                      +
                    </span>
                  )}
                  <span className="inline-flex items-center justify-center h-10 min-w-[2.75rem] px-3 bg-[var(--ui-surface-card)] border-[1.5px] border-[var(--ui-border)] rounded-lg text-lg font-mono font-bold text-[var(--ui-text-primary)] shadow-sm">
                    {part}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      {isHotkeyStep && (
        <div
          className="flex items-center justify-center gap-2 mt-4 mb-6"
          data-testid="tour-shortcut-badge"
        >
          {(shortcutLabelParts ?? ['⌘', '⇧', 'O']).map((part, i) => {
            const isMac = (platform ?? 'darwin') === 'darwin';
            return (
              <span key={part} className="inline-flex items-center">
                {i > 0 && !isMac && (
                  <span className="text-[var(--ui-text-subtle)] text-xs mx-1">
                    +
                  </span>
                )}
                <span className="inline-flex items-center justify-center h-10 min-w-[2.75rem] px-3 bg-[var(--ui-surface-card)] border-[1.5px] border-[var(--ui-border)] rounded-lg text-lg font-mono font-bold text-[var(--ui-text-primary)] shadow-sm">
                  {part}
                </span>
              </span>
            );
          })}
        </div>
      )}
      {validationMessage && (
        <div
          className="text-xs text-[var(--ui-status-warning)] mb-3 bg-[var(--ui-status-warning-surface)] rounded-md px-3 py-2"
          data-testid="tour-validation-message"
        >
          {validationMessage}
        </div>
      )}
      <div className="flex items-center justify-between">
        <button
          {...skipProps}
          data-testid="tour-skip-button"
          className="text-xs text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)] transition cursor-pointer"
        >
          {TOUR_TEXT.steps.skip}
        </button>
        <div className="flex items-center gap-2 ml-4 shrink-0">
          {index > 0 && (
            <button
              {...backProps}
              onClick={onPrev}
              data-testid="tour-back-button"
              className="bg-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] text-[var(--ui-action-foreground)] text-sm font-medium rounded-lg px-4 py-2 transition cursor-pointer"
            >
              {TOUR_TEXT.steps.back}
            </button>
          )}
          <button
            {...primaryProps}
            onClick={event => {
              if (!onBeforeNext(index)) {
                event.preventDefault();
                event.stopPropagation();
                return;
              }
              primaryProps.onClick?.(event);
            }}
            disabled={isHotkeyStep && hotkeyPhase !== 'done'}
            data-testid="tour-next-button"
            className={`text-sm font-medium rounded-lg px-4 py-2 transition ${
              isHotkeyStep && hotkeyPhase !== 'done'
                ? 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-subtle)] cursor-not-allowed opacity-50'
                : 'bg-[var(--ui-action)] text-[var(--ui-action-foreground)] hover:bg-[var(--ui-action-hover)] cursor-pointer'
            }`}
          >
            {TOUR_TEXT.steps.next}
          </button>
        </div>
      </div>
      <div className="text-xs text-[var(--ui-text-subtle)] mt-3 text-right">
        {i18n.t('tour.steps.stepCounter', {
          ns: 'interview',
          current: index + 1,
          total: totalSteps,
          defaultValue: '{{current}} / {{total}}',
        })}
      </div>
    </div>
  );
}

const tourOptions: Partial<Options> = {
  ...JOYRIDE_OPTIONS,
  overlayClickAction: false,
  buttons: ['primary', 'skip'],
  closeButtonAction: 'skip',
};

/** Apply or remove the shimmer CSS class on the target element. */
function applyShimmer(stepIndex: number, targets: Record<number, string>) {
  // Remove shimmer from all previous targets
  for (const el of document.querySelectorAll('.tour-shimmer')) {
    el.classList.remove('tour-shimmer');
  }

  const selector = targets[stepIndex];
  if (!selector) return;

  const el = document.querySelector(selector);
  if (el) {
    el.classList.add('tour-shimmer');
  }
}

/** Apply shimmer to a specific selector (overrides step-based shimmer). */
function applyShimmerTo(selector: string) {
  for (const el of document.querySelectorAll('.tour-shimmer')) {
    el.classList.remove('tour-shimmer');
  }
  const el = document.querySelector(selector);
  if (el) {
    el.classList.add('tour-shimmer');
  }
}

function expandQuickControlsIfCollapsed() {
  const container = document.querySelector('[data-testid="quick-controls"]');
  if (!container || container.getAttribute('data-collapsed') !== 'true') {
    return false;
  }

  const toggleBtn = document.querySelector(
    '[data-testid="quick-controls-toggle"]'
  ) as HTMLButtonElement | null;
  if (!toggleBtn) {
    return false;
  }

  toggleBtn.click();
  return true;
}

export function GuidedTour({
  onComplete,
  onOpenSettings,
  deselectSession,
  settingsAbortReset,
  settingsComplete,
  paused,
  shortcutLabelParts,
  viewModeShortcutParts,
  platform,
}: GuidedTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  // 中文：设备浮层存在时，以浮层作为高亮目标，并按可用空间避让。
  const [audioPanelPlacement, setAudioPanelPlacement] = useState<
    'right' | 'left' | 'top' | null
  >(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null
  );
  const [nextTargetUnavailableMessage, setNextTargetUnavailableMessage] =
    useState<string | null>(null);
  const [sttErrorDetected, setSttErrorDetected] = useState(false);
  const [hotkeyPhase, setHotkeyPhase] = useState<'idle' | 'hidden' | 'done'>(
    'idle'
  );
  const hotkeyPhaseRef = useRef(hotkeyPhase);
  hotkeyPhaseRef.current = hotkeyPhase;

  // Compute steps and shimmer targets at render time so TOUR_TEXT proxy
  // evaluates with the current i18n language (not the language at module load).
  const rawSteps = useMemo(() => getTourSteps(), []);
  const shimmerTargets = useMemo(() => getShimmerTargets(), []);

  // Include hotkeyPhase in the hotkey step's data field so Joyride's deep-equal
  // detects the change and recomputes the step (which carries the tooltipComponent).
  // The {shortcut} placeholder is kept as-is — TourTooltip splits and renders it as a kbd badge.
  const tourSteps = useMemo(() => {
    return rawSteps.map((step, i) => {
      const base = { ...step, dismissKeyAction: false as const };
      if (i === 7 && audioPanelPlacement) {
        return {
          ...base,
          target: '[data-testid="audio-devices-panel"]',
          placement: audioPanelPlacement,
          blockTargetInteraction: false,
        };
      }
      if (i === 11) {
        return { ...base, data: { hotkeyPhase } };
      }
      return base;
    });
  }, [rawSteps, hotkeyPhase, audioPanelPlacement]);

  useEffect(() => {
    if (paused || stepIndex !== 7) {
      setAudioPanelPlacement(null);
      return;
    }
    // 中文：提示卡片最大宽度加间距；空间不足时由浮动定位器置于面板上方。
    const requiredSideSpace = 400;
    let observedPanel: HTMLElement | null = null;
    const panelObserver = new MutationObserver(() => update());
    const update = () => {
      const panel = document.querySelector<HTMLElement>(
        '[data-testid="audio-devices-panel"]'
      );
      if (panel !== observedPanel) {
        panelObserver.disconnect();
        observedPanel = panel;
        if (panel)
          panelObserver.observe(panel, {
            attributes: true,
            attributeFilter: ['style'],
          });
      }
      if (!panel) {
        setAudioPanelPlacement(null);
        return;
      }
      const rect = panel.getBoundingClientRect();
      const next =
        window.innerWidth - rect.right >= requiredSideSpace
          ? 'right'
          : rect.left >= requiredSideSpace
            ? 'left'
            : 'top';
      setAudioPanelPlacement(next);
    };
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    update();
    return () => {
      observer.disconnect();
      panelObserver.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [paused, stepIndex]);

  /** 中文：执行下一步前置校验或设置导航；参数是当前步骤的零基索引。 */
  const handleBeforeNext = useCallback(
    (currentStepIndex: number) => {
      // 中文：首步由会话点击监听器自动选择，最后一步由完成逻辑收尾。
      if (currentStepIndex === 0 || currentStepIndex >= tourSteps.length - 1) {
        setNextTargetUnavailableMessage(null);
        return true;
      }

      // 中文：语音步骤的下一步直接进入设置子引导，避免依赖侧栏账户入口挂载状态。
      if (currentStepIndex === 10) {
        setNextTargetUnavailableMessage(null);
        setValidationMessage(null);
        onOpenSettings();
        return false;
      }

      const nextStep = tourSteps[currentStepIndex + 1];
      if (
        !nextStep ||
        typeof nextStep.target !== 'string' ||
        document.querySelector(nextStep.target)
      ) {
        setNextTargetUnavailableMessage(null);
        return true;
      }

      setNextTargetUnavailableMessage(
        TOUR_TEXT.validation.nextTargetUnavailable
      );
      return false;
    },
    [onOpenSettings, tourSteps]
  );

  useEffect(() => {
    setNextTargetUnavailableMessage(null);
  }, [stepIndex]);

  // Prevent body scrollbars while tour overlay is active
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      // Clean up shimmer on unmount
      for (const el of document.querySelectorAll('.tour-shimmer')) {
        el.classList.remove('tour-shimmer');
      }
    };
  }, []);

  // Apply shimmer and scroll to target when step changes
  useEffect(() => {
    // When paused (e.g., settings sub-tour active), clean up shimmer and bail
    if (paused) {
      for (const el of document.querySelectorAll('.tour-shimmer')) {
        el.classList.remove('tour-shimmer');
      }
      return;
    }

    // Reserve space for tooltip (~120px top margin)
    const TOOLTIP_MARGIN = 220;

    // When STT error is detected on step 10, shimmer quick-controls instead
    if (stepIndex === 10 && sttErrorDetected) {
      applyShimmerTo('[data-testid="quick-controls"]');
      scrollTargetIntoView(
        '[data-testid="quick-controls"]',
        50,
        TOOLTIP_MARGIN
      );
      return;
    }

    // Defer shimmer to avoid race with SettingsPageTour cleanup removing all .tour-shimmer
    const timer = setTimeout(() => {
      applyShimmer(stepIndex, shimmerTargets);
    }, 100);

    // Scroll target into view (instant, no animation)
    const target = tourSteps[stepIndex]?.target;
    if (typeof target === 'string') {
      scrollTargetIntoView(target, 50, TOOLTIP_MARGIN);
    }

    return () => clearTimeout(timer);
  }, [stepIndex, sttErrorDetected, tourSteps, shimmerTargets, paused]);

  // Opacity demo: simulate slider drag 100% → 60% → 100% when step 8 is active.
  // Uses direct value assignment + InputEvent dispatch to trigger React's onChange handler.
  useEffect(() => {
    if (stepIndex !== 8) return;
    const trigger = document.querySelector(
      '[data-testid="opacity-toggle"]'
    ) as HTMLButtonElement | null;
    if (trigger?.getAttribute('aria-expanded') === 'false') trigger.click();

    let cancelled = false;

    const setSliderValue = (value: number) => {
      const descriptor = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      );
      if (!descriptor?.set) return;
      const slider = document.querySelector(
        '[data-testid="opacity-slider"]'
      ) as HTMLInputElement | null;
      if (!slider) return;
      descriptor.set.call(slider, value);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    };

    const run = async () => {
      await new Promise(r => setTimeout(r, 500));
      if (cancelled) return;

      // Animate from 100 down to 60 over ~800ms
      const steps = 20;
      for (let i = 1; i <= steps; i++) {
        if (cancelled) return;
        const value = 100 - (40 * i) / steps;
        setSliderValue(Math.round(value));
        await new Promise(r => setTimeout(r, 40));
      }

      // Animate from 60 back to 100 over ~800ms
      for (let i = 1; i <= steps; i++) {
        if (cancelled) return;
        const value = 60 + (40 * i) / steps;
        setSliderValue(Math.round(value));
        await new Promise(r => setTimeout(r, 40));
      }
    };

    run();

    return () => {
      cancelled = true;
      if (trigger?.getAttribute('aria-expanded') === 'true') trigger.click();
    };
  }, [stepIndex]);

  // STT error detection: when step 11 (STT, index 10) is active, watch for error notifications
  useEffect(() => {
    if (stepIndex !== 10) {
      setSttErrorDetected(false);
      return;
    }

    let cancelled = false;
    const checkSttError = () => {
      // Check for notification banner or toast with error content
      const notifications = document.querySelectorAll(
        '[data-testid="notification-banner"], [data-testid="notification-toast-item"]'
      );
      for (const n of notifications) {
        if (n.textContent?.toUpperCase().includes('STT')) {
          return true;
        }
      }
      // Check status bar for STT error
      const sttError = document.querySelector(
        '[data-testid="status-stt-error"]'
      );
      if (sttError) return true;

      return false;
    };

    const interval = setInterval(() => {
      if (cancelled) return;
      if (checkSttError()) {
        setSttErrorDetected(true);
        setValidationMessage(TOUR_TEXT.validation.sttNotStarted);
      } else {
        setSttErrorDetected(false);
        setValidationMessage(null);
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [stepIndex]);

  // Hotkey step: listen for window visibility IPC to detect hide/show cycle
  useEffect(() => {
    if (stepIndex !== 11) {
      setHotkeyPhase('idle');
      return;
    }
    const cleanup = window.App.shortcut.onVisibilityChanged(({ visible }) => {
      if (!visible && hotkeyPhaseRef.current !== 'done') {
        hotkeyPhaseRef.current = 'hidden';
        setHotkeyPhase('hidden');
      } else if (visible && hotkeyPhaseRef.current === 'hidden') {
        hotkeyPhaseRef.current = 'done';
        setHotkeyPhase('done');
      }
    });
    return cleanup;
  }, [stepIndex]);

  // Quick controls collapse/expand: collapse on step 3 (view mode), expand on step 7 (audio device)
  const quickControlsCollapsedRef = useRef(false);
  useEffect(() => {
    if (stepIndex === 3) {
      // Collapse quick controls to unblock view mode area
      const container = document.querySelector(
        '[data-testid="quick-controls"]'
      );
      if (container && container.getAttribute('data-collapsed') !== 'true') {
        const toggleBtn = document.querySelector(
          '[data-testid="quick-controls-toggle"]'
        ) as HTMLButtonElement | null;
        if (toggleBtn) {
          toggleBtn.click();
          quickControlsCollapsedRef.current = true;
        }
      }
    } else if (stepIndex === 7) {
      // Expand quick controls for the audio device step
      if (expandQuickControlsIfCollapsed()) {
        quickControlsCollapsedRef.current = false;
      }
    }
  }, [stepIndex]);

  useEffect(() => {
    if (paused || stepIndex < 7 || stepIndex > 9) {
      return;
    }

    expandQuickControlsIfCollapsed();
    // 中文：音频入口与窗口工具栏分处不同区域，需在全页查找重建的目标。
    const restoreCurrentControl = () => {
      expandQuickControlsIfCollapsed();
      const selector = shimmerTargets[stepIndex];
      if (selector)
        document.querySelector(selector)?.classList.add('tour-shimmer');
    };
    restoreCurrentControl();
    const observer = new MutationObserver(restoreCurrentControl);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-collapsed'],
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, [stepIndex, shimmerTargets, paused]);

  // Mode-specific steps: programmatically switch view mode
  const MODE_BUTTON_INDEX: Record<number, number> = { 4: 0, 5: 1, 6: 2 };
  const programmaticModeSwitchRef = useRef(false);
  useEffect(() => {
    const modeIndex = MODE_BUTTON_INDEX[stepIndex];
    if (modeIndex === undefined) return;

    const toggle = document.querySelector('[data-testid="view-mode-toggle"]');
    if (!toggle) return;
    const btns = toggle.querySelectorAll('button');
    const btn = btns[modeIndex] as HTMLButtonElement | undefined;
    if (btn) {
      programmaticModeSwitchRef.current = true;
      btn.click();
      setTimeout(() => {
        programmaticModeSwitchRef.current = false;
      }, 150);
    }
  }, [stepIndex]);

  // Auto-advance: when user clicks a mode button that matches the expected mode,
  // advance to the next step. Listens for click events on the mode toggle.
  const EXPECTED_MODE_BTN: Record<number, number> = { 4: 0, 5: 1, 6: 2 };
  const advancedForModeRef = useRef<Record<number, boolean>>({});
  useEffect(() => {
    const expectedBtnIndex = EXPECTED_MODE_BTN[stepIndex];
    if (expectedBtnIndex === undefined) return;

    const handleClick = (e: MouseEvent) => {
      if (programmaticModeSwitchRef.current) return;
      if (advancedForModeRef.current[stepIndex]) return;

      const target = e.target as HTMLElement;
      const toggle = target.closest('[data-testid="view-mode-toggle"]');
      if (!toggle) return;

      const btns = Array.from(toggle.querySelectorAll('button'));
      const closestBtn = target.closest('button');
      if (!closestBtn) return;
      const clickedIndex = btns.indexOf(closestBtn);
      if (clickedIndex === expectedBtnIndex) {
        advancedForModeRef.current[stepIndex] = true;
        const floater = document.querySelector('.react-joyride__floater');
        if (floater) {
          const buttons = Array.from(floater.querySelectorAll('button'));
          const nextBtn = buttons.find(
            b =>
              b.textContent?.trim() === TOUR_TEXT.steps.next ||
              b.textContent?.trim() === '下一步'
          );
          if (nextBtn && (nextBtn as HTMLElement).offsetParent !== null) {
            (nextBtn as HTMLElement).click();
          }
        }
      }
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, [stepIndex]);

  // Cleanup: when leaving focus mode step (6), switch to teleprompter mode
  useEffect(() => {
    return () => {
      if (stepIndex === 6) {
        const toggle = document.querySelector(
          '[data-testid="view-mode-toggle"]'
        );
        if (toggle) {
          const btns = toggle.querySelectorAll('button');
          const teleprompterBtn = btns[1] as HTMLButtonElement | undefined;
          if (teleprompterBtn) {
            programmaticModeSwitchRef.current = true;
            teleprompterBtn.click();
            setTimeout(() => {
              programmaticModeSwitchRef.current = false;
            }, 150);
          }
        }
      }
    };
  }, [stepIndex]);

  /** Step 0: listen for session selection and auto-advance when context panel appears. */
  useEffect(() => {
    if (stepIndex !== 0) return;

    let cancelled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let safetyId: ReturnType<typeof setTimeout> | null = null;

    const startPolling = () => {
      setValidationMessage(null);
      const pid = setInterval(() => {
        if (cancelled) {
          clearInterval(pid);
          return;
        }
        const cp = document.querySelector(
          '[data-testid="interview-context-panel"]'
        );
        if (cp && cp.getBoundingClientRect().width > 0) {
          clearInterval(pid);
          setStepIndex(1);
        }
      }, 200);
      pollId = pid;
      safetyId = setTimeout(() => {
        if (!cancelled) {
          clearInterval(pid);
          const cp = document.querySelector(
            '[data-testid="interview-context-panel"]'
          );
          if (!cp || cp.getBoundingClientRect().width === 0) {
            setValidationMessage(TOUR_TEXT.validation.selectSession);
          }
        }
      }, 5000);
    };

    // Case 1: user clicks a session item directly
    const handleSessionClick = (e: MouseEvent) => {
      if (
        (e.target as HTMLElement).closest('[data-testid="session-item"]') &&
        !cancelled
      ) {
        startPolling();
      }
    };

    // Case 2: user clicks "Next" button → auto-click the first session item
    const handleNextClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      const text = btn.textContent?.trim();
      if ((text === 'Next' || text === '下一步') && !cancelled) {
        const firstSession = document.querySelector(
          '[data-testid="session-item"]'
        );
        if (firstSession) {
          // Click the INNER button (which has the actual onClick handler)
          const btn = firstSession.querySelector(
            'button'
          ) as HTMLElement | null;
          if (btn) btn.click();
        }
      }
    };

    document.addEventListener('click', handleSessionClick, true);
    document.addEventListener('click', handleNextClick, true);

    return () => {
      cancelled = true;
      if (pollId) clearInterval(pollId);
      if (safetyId) clearTimeout(safetyId);
      document.removeEventListener('click', handleSessionClick, true);
      document.removeEventListener('click', handleNextClick, true);
    };
  }, [stepIndex]);

  /** 中文：设置页中断后恢复入口，浮层以恢复计数重新定位。 */
  useEffect(() => {
    if (settingsAbortReset !== undefined && settingsAbortReset > 0) {
      setValidationMessage(null);
      setStepIndex(10);
    }
  }, [settingsAbortReset]);

  /** 中文：设置引导完成后回到主引导的最后一步（快捷键）。 */
  useEffect(() => {
    if (settingsComplete !== undefined && settingsComplete > 0) {
      setStepIndex(11);
      setValidationMessage(null);
      // Apply shimmer after a delay to ensure SettingsPageTour cleanup has finished
      const timer = setTimeout(() => {
        applyShimmer(11, shimmerTargets);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [settingsComplete, shimmerTargets]);

  const handleComplete = useCallback(() => {
    for (const el of document.querySelectorAll('.tour-shimmer')) {
      el.classList.remove('tour-shimmer');
    }
    onComplete();
  }, [onComplete]);

  // Auto-advance: when hotkey phase reaches 'done', click Next via Joyride's floater
  // so that STEP_AFTER → TOUR_END fires naturally, cleaning up tooltip and overlay.
  useEffect(() => {
    if (hotkeyPhase !== 'done') return;
    const timer = setTimeout(() => {
      const floater = document.querySelector('.react-joyride__floater');
      if (!floater) return;
      const btns = Array.from(floater.querySelectorAll('button'));
      const nextBtn = btns.find(
        b =>
          b.textContent?.trim() === TOUR_TEXT.steps.next ||
          b.textContent?.trim() === '下一步'
      );
      if (nextBtn && (nextBtn as HTMLElement).offsetParent !== null) {
        (nextBtn as HTMLElement).click();
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [hotkeyPhase]);

  const handlePrev = useCallback(() => {
    setValidationMessage(null);
    setNextTargetUnavailableMessage(null);
    setSttErrorDetected(false);
    setStepIndex(prev => {
      if (prev === 1) {
        deselectSession();
      }
      return Math.max(0, prev - 1);
    });
  }, [deselectSession]);

  const handleEvent = useCallback(
    (data: EventData) => {
      const { type, index, origin, action } = data;

      // Tour finished (all steps done) or user clicked skip button.
      if (type === EVENTS.TOUR_END && origin !== ORIGIN.BUTTON_PRIMARY) {
        handleComplete();
        return;
      }

      if (type === EVENTS.STEP_AFTER) {
        // Tour paused (run=false): Joyride fires STEP_AFTER with action='stop'.
        // Do NOT advance — the tour will resume at the current step.
        if (action === 'stop') {
          return;
        }

        // Back button: go to previous step
        if (action === 'prev') {
          setValidationMessage(null);
          setSttErrorDetected(false);
          setHotkeyPhase('idle');
          if (index === 1) {
            deselectSession();
          }
          setStepIndex(Math.max(0, index - 1));
          return;
        }

        // Step 0: the useEffect click listener handles auto-selecting a session
        // and advancing when the context panel appears. Don't interfere.
        if (index === 0) {
          return;
        }

        // 中文：快捷键步骤（索引 11）必须完成隐藏/恢复后才能结束引导。
        if (index === 11 && hotkeyPhaseRef.current !== 'done') {
          return;
        }

        // Last step completed: finish the tour
        if (index === tourSteps.length - 1) {
          handleComplete();
          return;
        }

        // Validate next step target exists before advancing.
        // Without this check, Joyride fires TOUR_END if the target is missing,
        // which silently exits the tour.
        const nextStep = tourSteps[index + 1];
        if (nextStep && typeof nextStep.target === 'string') {
          const el = document.querySelector(nextStep.target);
          if (!el) {
            setNextTargetUnavailableMessage(
              TOUR_TEXT.validation.nextTargetUnavailable
            );
            return;
          }
        }

        // Clear any previous validation message and advance to next step.
        setValidationMessage(null);
        setNextTargetUnavailableMessage(null);
        setStepIndex(index + 1);
      }
    },
    [handleComplete, deselectSession, tourSteps]
  );

  // Don't use useCallback — Joyride memoizes the tooltip component internally,
  // so we need a fresh reference every render to propagate hotkeyPhase changes.
  const tooltipComponent = (props: TooltipRenderProps) => (
    <TourTooltip
      {...props}
      onPrev={handlePrev}
      onBeforeNext={handleBeforeNext}
      validationMessage={nextTargetUnavailableMessage ?? validationMessage}
      totalSteps={tourSteps.length}
      hotkeyPhase={hotkeyPhase}
      shortcutLabelParts={shortcutLabelParts}
      viewModeShortcutParts={viewModeShortcutParts}
      platform={platform}
    />
  );

  return (
    <>
      <Joyride
        key={settingsAbortReset ?? 0}
        steps={tourSteps}
        stepIndex={stepIndex}
        run={!paused}
        continuous={false}
        scrollToFirstStep={false}
        beaconComponent={() => null}
        options={tourOptions}
        styles={JOYRIDE_STYLES}
        locale={{
          next: TOUR_TEXT.steps.next,
          skip: TOUR_TEXT.steps.skip,
        }}
        tooltipComponent={tooltipComponent}
        onEvent={handleEvent}
      />
    </>
  );
}
