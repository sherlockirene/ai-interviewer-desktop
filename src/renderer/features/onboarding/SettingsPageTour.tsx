import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EVENTS, Joyride } from 'react-joyride';
import type { EventData, TooltipRenderProps } from 'react-joyride';
import { useAuthSessionState } from 'renderer/features/auth';
import { SettingsTourTooltip } from './SettingsTourTooltip';
import { JOYRIDE_OPTIONS_SUB_TOUR, JOYRIDE_STYLES } from './joyrideStyles';
import { scrollTargetIntoView } from './scrollUtils';
import {
  type SettingsTourContext,
  getByokSettingsSteps,
  getServerSettingsSteps,
} from './settingsTourSteps';
import { TOUR_TEXT } from './text/tourText';
import {
  closeSettingsTourOverlays,
  isSettingsTourValidationPending,
} from './settingsTourPresentation';

interface SettingsPageTourProps {
  /** 中文：用户选择的服务使用方式，仅决定引导顺序。 */
  usageMode: 'server' | 'byok';
  /** 中文：设置引导完成，返回来源页继续主引导。 */
  onComplete: () => void;
  /** 中文：目标不可用或主动返回，恢复主引导的设置入口。 */
  onAbort: () => void;
  /** 中文：主动跳过整个引导。 */
  onSkip: () => void;
  /** 中文：现有设置中的可用服务，仅用于文案与高亮定位。 */
  tourContext: SettingsTourContext;
}

/**
 * Apply or remove the shimmer CSS class on the settings tour target.
 * Returns a cleanup function to cancel pending deferred operations.
 */
function applySettingsShimmer(
  /** 中文：当前步骤索引，仅用于显示与其对应的高亮目标。 */
  stepIndex: number,
  /** 中文：步骤生成器提供的目标选择器，空值表示无需高亮按钮。 */
  shimmerTargets: (string | null)[]
): () => void {
  for (const el of document.querySelectorAll('.tour-shimmer')) {
    el.classList.remove('tour-shimmer');
  }

  const selector = shimmerTargets[stepIndex];
  if (!selector) return () => {};

  let cancelled = false;
  let retryInterval: ReturnType<typeof setInterval> | null = null;
  let innerTimer: ReturnType<typeof setTimeout> | null = null;

  const tryApply = (): boolean => {
    if (cancelled) return true; // stop retrying
    const els = document.querySelectorAll(selector);
    for (const el of els) {
      if (el instanceof HTMLElement && el.offsetParent !== null) {
        el.classList.add('tour-shimmer');
        return true;
      }
    }
    return false;
  };

  // Defer shimmer application to avoid race with GuidedTour's 100ms setTimeout
  // clearing all .tour-shimmer classes. We wait 200ms to apply AFTER GuidedTour.
  const rafId = requestAnimationFrame(() => {
    innerTimer = setTimeout(() => {
      if (cancelled) return;
      if (!tryApply()) {
        let elapsed = 0;
        retryInterval = setInterval(() => {
          elapsed += 200;
          if (tryApply() || elapsed >= 3000) {
            if (retryInterval) clearInterval(retryInterval);
          }
        }, 200);
      }
    }, 200);
  });

  return () => {
    cancelled = true;
    if (innerTimer) clearTimeout(innerTimer);
    if (retryInterval) clearInterval(retryInterval);
    cancelAnimationFrame(rafId);
    for (const el of document.querySelectorAll('.tour-shimmer')) {
      el.classList.remove('tour-shimmer');
    }
  };
}

/** 中文：只编排引导展示，模型和凭据选择由现有设置动作完成。 */
export function SettingsPageTour({
  usageMode,
  onComplete,
  onAbort,
  onSkip,
  tourContext,
}: SettingsPageTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  /** 中文：完成、跳过和异常退出只能通知父流程一次。 */
  const endedRef = useRef(false);
  /** 中文：阻止懒加载或帧等待完成后重新打开已退出的设置浮层。 */
  const mountedRef = useRef(true);
  const authSession = useAuthSessionState();
  const isAuthenticated = authSession.state.session.status === 'authenticated';
  /** 中文：初始登录态决定本次顺序，登录后不删除正在运行的步骤。 */
  const [authenticatedAtStart] = useState(isAuthenticated);
  const { steps, shimmerTargets } = useMemo(
    () =>
      usageMode === 'server'
        ? getServerSettingsSteps(
            tourContext,
            authenticatedAtStart,
            () => mountedRef.current && !endedRef.current
          )
        : getByokSettingsSteps(
            tourContext,
            () => mountedRef.current && !endedRef.current
          ),
    [usageMode, tourContext, authenticatedAtStart]
  );
  const finish = useCallback(
    /** 中文：三种互斥的结束原因；异常退出回到主引导设置入口。 */
    (reason: 'complete' | 'skip' | 'abort') => {
      if (endedRef.current) return;
      if (reason !== 'abort' && isSettingsTourValidationPending()) return;
      endedRef.current = true;
      closeSettingsTourOverlays();
      if (reason === 'complete') onComplete();
      else if (reason === 'skip') onSkip();
      else onAbort();
    },
    [onComplete, onSkip, onAbort]
  );
  const advance = useCallback(() => {
    if (endedRef.current || isSettingsTourValidationPending()) return;
    if (stepIndex === steps.length - 1) finish('complete');
    else setStepIndex(stepIndex + 1);
  }, [stepIndex, steps.length, finish]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    mountedRef.current = true;
    document.body.style.overflow = 'hidden';
    return () => {
      mountedRef.current = false;
      document.body.style.overflow = prev;
      closeSettingsTourOverlays();
    };
  }, []);
  useEffect(() => {
    const cancelShimmer = applySettingsShimmer(stepIndex, shimmerTargets);
    const target = steps[stepIndex]?.target;
    if (typeof target === 'string') scrollTargetIntoView(target, 50, 220);
    return cancelShimmer;
  }, [stepIndex, steps, shimmerTargets]);

  const isLoginStep = steps[stepIndex]?.id === 'login';
  useEffect(() => {
    if (isLoginStep && isAuthenticated) advance();
  }, [isLoginStep, isAuthenticated, advance]);

  // 中文：等待当前点击的 React 提交，仅在卡片确实选中后推进引导。
  useEffect(() => {
    const target = steps[stepIndex]?.target;
    const isProviderStep =
      target === '[data-testid="settings-text-cards"]' ||
      target === '[data-testid="settings-embedding-cards"]' ||
      target === '[data-testid="settings-stt-cards"]';
    if (!isProviderStep || typeof target !== 'string') return;
    let frame: number | undefined;
    const handleClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLButtonElement>(
        '[data-testid="provider-card-select"], [data-testid="stt-provider-select"]'
      );
      if (
        !button ||
        button.disabled ||
        !document.querySelector(target)?.contains(button)
      )
        return;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (button.getAttribute('aria-pressed') === 'true') advance();
      });
    };
    document.addEventListener('click', handleClick);
    return () => {
      document.removeEventListener('click', handleClick);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [stepIndex, steps, advance]);

  const handlePrev = useCallback(() => {
    if (endedRef.current || isSettingsTourValidationPending()) return;
    setStepIndex(prev => {
      const previous = prev - 1;
      return Math.max(
        0,
        !isAuthenticated && steps[previous]?.id === 'billing'
          ? previous - 1
          : previous
      );
    });
  }, [isAuthenticated, steps]);

  const handleEvent = useCallback(
    (data: EventData) => {
      if (endedRef.current) return;
      if (data.type === EVENTS.ERROR || data.type === EVENTS.TARGET_NOT_FOUND) {
        console.warn('[onboarding] settings tour target unavailable', {
          event: data.type,
          stepIndex: data.index,
          target: steps[data.index]?.target,
          message: data.error?.message,
        });
        finish('abort');
        return;
      }
      if (data.type === EVENTS.TOUR_END) {
        if (data.action === 'skip' || data.status === 'skipped') finish('skip');
        else if (data.status === 'finished') finish('complete');
        else {
          console.warn('[onboarding] settings tour interrupted', {
            action: data.action,
            status: data.status,
            stepIndex: data.index,
          });
          finish('abort');
        }
        return;
      }
      if (data.type === EVENTS.STEP_AFTER && data.index === stepIndex) {
        if (isSettingsTourValidationPending()) return;
        if (data.action === 'prev') handlePrev();
        else if (data.action === 'next' || data.action === 'close') advance();
      }
    },
    [stepIndex, steps, advance, finish, handlePrev]
  );
  const skipLogin = useCallback(() => {
    if (endedRef.current || isSettingsTourValidationPending()) return;
    const firstCapability = steps.findIndex(
      step => step.target === '[data-testid="settings-text-cards"]'
    );
    if (firstCapability >= 0) setStepIndex(firstCapability);
  }, [steps]);
  const tooltipComponent = useCallback(
    (props: TooltipRenderProps) => (
      <SettingsTourTooltip
        {...props}
        onPrev={handlePrev}
        totalSteps={steps.length}
        isAuthenticated={isAuthenticated}
        isLoginStep={props.step.id === 'login'}
        onConfirmSkip={skipLogin}
        onConfirmBack={() => {}}
      />
    ),
    [handlePrev, steps.length, isAuthenticated, skipLogin]
  );

  return (
    <Joyride
      steps={steps}
      stepIndex={stepIndex}
      run
      continuous={false}
      scrollToFirstStep
      beaconComponent={() => null}
      options={JOYRIDE_OPTIONS_SUB_TOUR}
      styles={JOYRIDE_STYLES}
      locale={{ next: TOUR_TEXT.steps.next, skip: TOUR_TEXT.steps.skip }}
      tooltipComponent={tooltipComponent}
      onEvent={handleEvent}
    />
  );
}
