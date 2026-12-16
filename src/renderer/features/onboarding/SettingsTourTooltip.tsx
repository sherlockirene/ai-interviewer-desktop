import i18n from 'i18n';
// 中文：设置子引导的提示框，只负责展示、上一页及跳过登录确认。
import { useEffect, useState } from 'react';
import type { TooltipRenderProps } from 'react-joyride';
import { isSettingsTourValidationPending } from './settingsTourPresentation';
import { TOUR_TEXT } from './text/tourText';
import { useTooltipNudge } from './useTooltipNudge';

/** 中文：浮层引擎提供定位及按钮属性；额外回调仅用于引导，不修改配置。 */
export interface SettingsTourTooltipProps extends TooltipRenderProps {
  /** 中文：返回上一个引导步骤。 */
  onPrev: () => void;
  /** 中文：本次固定序列的总步骤数。 */
  totalSteps: number;
  /** 中文：当前真实登录态，仅控制登录提醒。 */
  isAuthenticated: boolean;
  /** 中文：按步骤身份识别登录，不依赖数组下标。 */
  isLoginStep: boolean;
  /** 中文：确认暂时跳过登录，继续引导。 */
  onConfirmSkip: () => void;
  /** 中文：取消跳过确认，回到登录提醒。 */
  onConfirmBack: () => void;
  /** 中文：正式凭据验证进行中，禁止切换引导步骤或跳过。 */
  isTransitionBlocked?: boolean;
}
export function SettingsTourTooltip({
  step,
  index,
  isLastStep: _isLastStep,
  size: _size,
  backProps,
  closeProps: _closeProps,
  controls: _controls,
  primaryProps,
  skipProps,
  tooltipProps,
  onPrev,
  totalSteps,
  isAuthenticated,
  isLoginStep,
  onConfirmSkip,
  onConfirmBack,
  isTransitionBlocked,
}: SettingsTourTooltipProps) {
  useTooltipNudge();
  const [confirmState, setConfirmState] = useState(false);
  /** 中文：直接投影正式表单状态，不通过浮层引擎重建步骤或另建验证状态。 */
  const [validationPending, setValidationPending] = useState(
    isSettingsTourValidationPending
  );
  const transitionBlocked = isTransitionBlocked ?? validationPending;
  useEffect(() => {
    const update = () =>
      setValidationPending(isSettingsTourValidationPending());
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled'],
    });
    update();
    return () => observer.disconnect();
  }, []);

  if (confirmState) {
    return (
      <div
        data-settings-tour-tooltip
        className="rounded-xl bg-[var(--ui-surface-popover)] p-5 shadow-[var(--ui-panel-shadow)] max-w-sm"
        {...tooltipProps}
      >
        <h3 className="text-base font-semibold text-[var(--ui-text-primary)] mb-2">
          {TOUR_TEXT.settingsTour.serverLoginConfirmTitle}
        </h3>
        <div className="text-sm text-[var(--ui-text-primary)] leading-relaxed mb-4">
          {TOUR_TEXT.settingsTour.serverLoginConfirmDesc}
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            disabled={transitionBlocked}
            onClick={() => {
              setConfirmState(false);
              onConfirmSkip();
            }}
            className="text-xs text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)] transition cursor-pointer disabled:opacity-40 disabled:cursor-wait"
          >
            {TOUR_TEXT.settingsTour.serverLoginConfirmSkip}
          </button>
          <button
            disabled={transitionBlocked}
            onClick={() => {
              setConfirmState(false);
              onConfirmBack();
            }}
            className="bg-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] text-[var(--ui-action-foreground)] text-sm font-medium rounded-lg px-4 py-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-wait"
          >
            {TOUR_TEXT.settingsTour.serverLoginConfirmBack}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-settings-tour-tooltip
      className="rounded-xl bg-[var(--ui-surface-popover)] p-5 shadow-[var(--ui-panel-shadow)] max-w-sm"
      {...tooltipProps}
    >
      {step.title && (
        <h3 className="text-base font-semibold text-[var(--ui-text-primary)] mb-2">
          {step.title}
        </h3>
      )}
      <div className="text-sm text-[var(--ui-text-primary)] leading-relaxed mb-4">
        {step.content}
      </div>
      <div className="flex items-center justify-between">
        {!isAuthenticated && isLoginStep ? (
          <button
            data-testid="tour-skip-button"
            disabled={transitionBlocked}
            onClick={() => setConfirmState(true)}
            className="text-xs text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)] transition cursor-pointer disabled:opacity-40 disabled:cursor-wait"
          >
            {TOUR_TEXT.steps.skip}
          </button>
        ) : (
          <button
            {...skipProps}
            disabled={transitionBlocked}
            data-testid="tour-skip-button"
            className="text-xs text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)] transition cursor-pointer disabled:opacity-40 disabled:cursor-wait"
          >
            {TOUR_TEXT.steps.skip}
          </button>
        )}
        <div className="flex items-center gap-2">
          {index > 0 && (
            <button
              {...backProps}
              disabled={transitionBlocked}
              data-testid="tour-back-button"
              onClick={onPrev}
              className="bg-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] text-[var(--ui-action-foreground)] text-sm font-medium rounded-lg px-4 py-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-wait"
            >
              {TOUR_TEXT.steps.back}
            </button>
          )}
          {!isAuthenticated && isLoginStep ? (
            <button
              data-testid="tour-next-button"
              disabled={transitionBlocked}
              onClick={() => setConfirmState(true)}
              className="bg-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] text-[var(--ui-action-foreground)] text-sm font-medium rounded-lg px-4 py-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-wait"
            >
              {TOUR_TEXT.steps.next}
            </button>
          ) : (
            <button
              {...primaryProps}
              disabled={transitionBlocked}
              data-testid="tour-next-button"
              className="bg-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] text-[var(--ui-action-foreground)] text-sm font-medium rounded-lg px-4 py-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-wait"
            >
              {TOUR_TEXT.steps.next}
            </button>
          )}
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
