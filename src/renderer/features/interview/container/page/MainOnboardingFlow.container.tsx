// Main onboarding flow mounted by MainScreen when onboarding is active.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSettingsPageActive } from 'renderer/app/SettingsPageNavigationFrame';
import { DoodleArrow } from 'renderer/features/onboarding/DoodleArrow';
import { GuidedTour } from 'renderer/features/onboarding/GuidedTour';
import { ModeSelectModal } from 'renderer/features/onboarding/ModeSelectModal';
import { SettingsPageTour } from 'renderer/features/onboarding/SettingsPageTour';
import type { SettingsTourContext } from 'renderer/features/onboarding/settingsTourSteps';
import { TOUR_TEXT } from 'renderer/features/onboarding/text/tourText';
import { ConfettiCanvas } from 'renderer/shared/ui/ConfettiCanvas';
import { formatAcceleratorForDisplay } from 'renderer/shared/utils/formatAccelerator';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useShortcutCacheStore } from 'renderer/store/shortcut/shortcutCacheStore';

import '../../exitConfirm.css';

export type MainOnboardingFlowProps = {
  /** 中文：打开统一整页设置入口。 */
  openSettings: () => void;
  /** 中文：引导完成时回到保留的来源页。 */
  closeSettings: () => void;
  /** 重新开始引导流程时触发。 */
  onTourRestart?: () => void;
  /** 引导需要取消当前会话选择时触发。 */
  deselectSession: () => void;
  /** 退出确认遮罩可见性变化时通知主屏。 */
  onExitConfirmChange?: (visible: boolean) => void;
  /** 设置页引导可见性变化时通知主屏。 */
  onSettingsTourChange?: (active: boolean) => void;
};

/** 引导积分领取状态，用于渲染退出确认里的领取反馈。 */
type GrantStatus = 'granted' | 'already_claimed' | 'not_logged_in' | null;

export function MainOnboardingFlow({
  openSettings,
  closeSettings,
  onTourRestart: _onTourRestart,
  deselectSession,
  onExitConfirmChange,
  onSettingsTourChange,
}: MainOnboardingFlowProps) {
  const [showModeSelect, setShowModeSelect] = useState(true);
  const [showTour, setShowTour] = useState(false);
  const [showSettingsTour, setShowSettingsTour] = useState(false);
  const settingsPageActive = useSettingsPageActive();
  const previousSettingsPageActive = useRef(settingsPageActive);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [grantStatus, setGrantStatus] = useState<GrantStatus>(null);
  const [grantBalance, setGrantBalance] = useState<number>(0);
  const [settingsAbortCounter, setSettingsAbortCounter] = useState(0);
  const [settingsCompleteCounter, setSettingsCompleteCounter] = useState(0);
  const dontShowOnStartup = useSettingsStore(s => s.dontShowOnStartup);
  const [dontShowAgain, setDontShowAgain] = useState(dontShowOnStartup);

  useEffect(() => {
    onExitConfirmChange?.(showExitConfirm);
  }, [showExitConfirm, onExitConfirmChange]);

  useEffect(() => {
    onSettingsTourChange?.(showSettingsTour);
  }, [showSettingsTour, onSettingsTourChange]);

  const usageMode = useSettingsStore(s => s.usageMode);
  const setUsageMode = useSettingsStore(s => s.setUsageMode);
  const completeOnboarding = useSettingsStore(s => s.completeOnboarding);
  const availableProvidersByDomain = useSettingsStore(
    s => s.availableProvidersByDomain
  );
  const providerSourceByDomain = useSettingsStore(
    s => s.providerSourceByDomain
  );

  const shortcutConfig = useShortcutCacheStore(s => s.config);
  const platform = window.App?.runtime?.platform ?? 'darwin';
  const shortcutLabelParts = useMemo(() => {
    if (!shortcutConfig) return ['⌘', '⇧', 'O'];
    const binding = shortcutConfig.bindings.find(
      b => b.actionId === 'window.toggleVisibility'
    );
    if (!binding) return ['⌘', '⇧', 'O'];
    return formatAcceleratorForDisplay(binding.accelerator, platform);
  }, [shortcutConfig, platform]);

  const viewModeShortcutParts = useMemo(() => {
    return formatAcceleratorForDisplay('Ctrl+Shift+V', platform);
  }, [platform]);

  const tourContext: SettingsTourContext = useMemo(
    () => ({
      textProviders: availableProvidersByDomain.ai ?? [],
      embeddingProviders: availableProvidersByDomain.embedding ?? [],
      sttProviders: availableProvidersByDomain.stt ?? [],
      providerSourceByDomain:
        providerSourceByDomain as SettingsTourContext['providerSourceByDomain'],
    }),
    [availableProvidersByDomain, providerSourceByDomain]
  );

  const handleModeSelect = (mode: 'server' | 'byok') => {
    setUsageMode(mode);
    setShowModeSelect(false);
    setShowTour(true);
  };

  const handleSkip = () => {
    setUsageMode('skipped');
    useSettingsStore.getState().closeOnboarding();
  };

  const handleOpenSettings = () => {
    openSettings();
    setShowSettingsTour(true);
  };

  const cleanupDoneRef = useRef(false);
  const prevShowRef = useRef(showSettingsTour);

  const handleSettingsComplete = () => {
    cleanupDoneRef.current = true;
    closeSettings();
    setShowSettingsTour(false);
    setSettingsCompleteCounter(c => c + 1);
  };

  const handleSettingsSkip = () => {
    cleanupDoneRef.current = true;
    closeSettings();
    setShowSettingsTour(false);
    setShowTour(false);
    setShowModeSelect(false);
    completeOnboarding(dontShowAgain);
  };

  const handleSettingsAbort = () => {
    // 中文：异常回调与路由退出监听共享这次结束，不重复推进恢复计数。
    cleanupDoneRef.current = true;
    // 中文：页面返回已经完成导航时只恢复引导，不再重复返回。
    if (settingsPageActive !== false) closeSettings();
    setShowSettingsTour(false);
    setSettingsAbortCounter(c => c + 1);
  };

  // 中文：来源页保持挂载；离开设置时退出其引导，避免 portal 遮罩滞留。
  useEffect(() => {
    const wasActive = previousSettingsPageActive.current;
    previousSettingsPageActive.current = settingsPageActive;
    if (
      wasActive === true &&
      settingsPageActive === false &&
      showSettingsTour
    ) {
      setShowSettingsTour(false);
    }
  }, [settingsPageActive, showSettingsTour]);

  useEffect(() => {
    const wasShowing = prevShowRef.current;
    prevShowRef.current = showSettingsTour;
    if (wasShowing && !showSettingsTour) {
      if (cleanupDoneRef.current) {
        cleanupDoneRef.current = false;
      } else {
        handleSettingsAbort();
      }
    }
  }, [showSettingsTour]);

  const handleExitConfirm = () => {
    setShowExitConfirm(false);
    onExitConfirmChange?.(false);
    setShowTour(false);
    setShowModeSelect(false);
    completeOnboarding(dontShowAgain);
  };

  const handleTourComplete = () => {
    setShowExitConfirm(true);
    const authApi = window.App?.auth;
    if (!authApi) return;
    authApi
      .getSessionSnapshot()
      .then(session => {
        if (session.status === 'authenticated') {
          return authApi.completeOnboarding().then(result => {
            if (result.granted) {
              setGrantStatus('granted');
              setGrantBalance(result.balance ?? 0);
            } else {
              setGrantStatus('already_claimed');
            }
          });
        }
        setGrantStatus('not_logged_in');
        localStorage.setItem('pendingOnboardingGrant', 'true');
      })
      .catch(() => {
        localStorage.setItem('pendingOnboardingGrant', 'true');
      });
  };

  return (
    <>
      {showModeSelect && !usageMode && (
        <ModeSelectModal onModeSelect={handleModeSelect} onSkip={handleSkip} />
      )}
      {showTour && (
        <GuidedTour
          onComplete={handleTourComplete}
          onOpenSettings={handleOpenSettings}
          deselectSession={deselectSession}
          settingsAbortReset={settingsAbortCounter}
          settingsComplete={settingsCompleteCounter}
          paused={showSettingsTour}
          shortcutLabelParts={shortcutLabelParts}
          viewModeShortcutParts={viewModeShortcutParts}
          platform={platform}
        />
      )}
      {showSettingsTour && usageMode && usageMode !== 'skipped' && (
        <SettingsPageTour
          usageMode={usageMode}
          onComplete={handleSettingsComplete}
          onAbort={handleSettingsAbort}
          onSkip={handleSettingsSkip}
          tourContext={tourContext}
        />
      )}
      {showExitConfirm && (
        <>
          <ConfettiCanvas active duration={5000} />
          <DoodleArrow />
          <div
            className="fixed inset-0 z-[10002] flex items-center justify-center bg-[var(--ui-overlay)]"
            data-testid="tour-exit-confirm"
          >
            <div className="exit-confirm-glow max-w-sm">
              <div className="exit-confirm-glow-inner">
                <div className="exit-sparkle" />
                <div className="exit-sparkle" />
                <div className="exit-sparkle" />
                <div className="exit-sparkle" />
                <h3 className="text-base font-semibold text-[var(--ui-text-primary)] mb-2 relative">
                  {TOUR_TEXT.exitConfirm.title}
                </h3>
                {grantStatus === 'granted' && (
                  <p
                    className="text-sm text-[var(--ui-status-success)] leading-relaxed mb-5 relative"
                    data-testid="onboarding-points-granted"
                  >
                    {TOUR_TEXT.exitConfirm.pointsGranted
                      .replace('{{amount}}', '100')
                      .replace('{{balance}}', String(grantBalance))}
                  </p>
                )}
                {grantStatus === 'already_claimed' && (
                  <p
                    className="text-sm text-[var(--ui-text-secondary)] leading-relaxed mb-5 relative"
                    data-testid="onboarding-points-already-claimed"
                  >
                    {TOUR_TEXT.exitConfirm.pointsAlreadyClaimed}
                  </p>
                )}
                {grantStatus === 'not_logged_in' && (
                  <p
                    className="text-sm text-[var(--ui-text-secondary)] leading-relaxed mb-5 relative"
                    data-testid="onboarding-points-not-logged-in"
                  >
                    {TOUR_TEXT.exitConfirm.pointsNotLoggedIn}
                  </p>
                )}
                {grantStatus === null && (
                  <p className="text-sm text-[var(--ui-text-primary)] leading-relaxed mb-5 relative">
                    {TOUR_TEXT.exitConfirm.message}
                  </p>
                )}
                <span
                  data-testid="onboarding-grant-status"
                  data-status={grantStatus ?? 'pending'}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleExitConfirm}
                  className="bg-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] text-[var(--ui-action-foreground)] text-sm font-medium rounded-lg px-6 py-2.5 transition cursor-pointer relative"
                  data-testid="tour-exit-confirm-button"
                >
                  {TOUR_TEXT.exitConfirm.confirm}
                </button>
                <label className="flex items-center gap-2 justify-center mt-4 relative cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dontShowAgain}
                    onChange={e => setDontShowAgain(e.target.checked)}
                    className="accent-[var(--ui-action)]"
                    data-testid="tour-dont-show-again"
                  />
                  <span className="text-sm text-[var(--ui-text-secondary)]">
                    {TOUR_TEXT.exitConfirm.dontShowAgain}
                  </span>
                </label>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
