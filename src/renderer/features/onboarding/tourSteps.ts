import type { Step } from 'react-joyride';
import { TOUR_TEXT } from './text/tourText';

/**
 * Twelve-step guided tour for the main interview screen.
 *
 * Each step highlights a region (spotlight). Steps with `shimmerTarget`
 * additionally apply a pulsing shimmer to the interactive element.
 *
 * NOTE: This is a function (not a static array) so that TOUR_TEXT proxy
 * values are evaluated at render time with the current i18n language,
 * not at module load time when the language may still be the fallback.
 */
export function getTourSteps(): Step[] {
  return [
    {
      target: '[data-testid="replay-list"]',
      title: TOUR_TEXT.steps.step1Title,
      content: TOUR_TEXT.steps.step1Desc,
      placement: 'right',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="interview-context-panel"]',
      title: TOUR_TEXT.steps.step2Title,
      content: TOUR_TEXT.steps.step2Desc,
      placement: 'top' as const,
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="replay-scroll-area"]',
      title: TOUR_TEXT.steps.step3Title,
      content: TOUR_TEXT.steps.step3Desc,
      placement: 'left',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="replay-action-bar"]',
      title: TOUR_TEXT.steps.viewModeTitle,
      content: TOUR_TEXT.steps.viewModeDesc,
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="replay-scroll-area"]',
      title: TOUR_TEXT.steps.standardModeTitle,
      content: TOUR_TEXT.steps.standardModeDesc,
      placement: 'left',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="replay-scroll-area"]',
      title: TOUR_TEXT.steps.teleprompterModeTitle,
      content: TOUR_TEXT.steps.teleprompterModeDesc,
      placement: 'left',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="replay-scroll-area"]',
      title: TOUR_TEXT.steps.focusModeTitle,
      content: TOUR_TEXT.steps.focusModeDesc,
      placement: 'left',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="audio-devices-toggle"]',
      title: TOUR_TEXT.steps.step4Title,
      content: TOUR_TEXT.steps.step4Desc,
      placement: 'top',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="quick-controls"]',
      title: TOUR_TEXT.steps.step5Title,
      content: TOUR_TEXT.steps.step5Desc,
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="quick-controls"]',
      title: TOUR_TEXT.steps.step6Title,
      content: TOUR_TEXT.steps.step6Desc,
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="pending-question-card"]',
      title: TOUR_TEXT.steps.step7Title,
      content: TOUR_TEXT.steps.step7Desc,
      placement: 'left',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="shortcut-hint"]',
      title: TOUR_TEXT.steps.hotkeyTitle,
      content: TOUR_TEXT.steps.hotkeyDesc,
      placement: 'top',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
  ];
}

/** Map of step index → CSS selector for the shimmer target. */
export function getShimmerTargets(): Record<number, string> {
  return {
    0: '[data-testid="session-item"]',
    3: '[data-testid="view-mode-toggle"]',
    4: '[data-testid="view-mode-standard-btn"]',
    5: '[data-testid="view-mode-teleprompter-btn"]',
    6: '[data-testid="view-mode-focus-btn"]',
    7: '[data-testid="audio-devices-toggle"]',
    8: '[data-testid="opacity-toggle"]',
    9: '[data-testid="always-on-top-toggle"]',
    10: '[data-testid="stt-button"]',
    11: '[data-testid="shortcut-hint"]',
  };
}
