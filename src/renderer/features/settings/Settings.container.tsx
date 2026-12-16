import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getInterviewRuntime } from 'renderer/application/runtime/bootstrap/interviewRuntime';
import { getKnowledgeDocumentImportRuntime } from 'renderer/application/runtime/bootstrap/knowledgeDocumentImportRuntime';
import { normalizeSettingsNavigationTarget } from 'shared/settingsNavigationTarget';

import {
  AuthSessionSettingsSection,
  useAuthSessionSettingsProps,
} from 'renderer/features/auth';

import { SettingsView } from './Settings.view';
import { useKnowledgeDocumentImport } from './hooks/useKnowledgeDocumentImport';
import { useSettingScreenState } from './hooks/useSettingScreenState';
import { PlanPurchaseSettingsSection } from './ui/PlanPurchaseSettingsSection';
import { SettingsNotificationControl } from './ui/SettingsNotificationControl';
import { SettingsStatusBar } from './ui/SettingsStatusBar';
import { SettingsWindowChrome } from './ui/SettingsWindowChrome';

/** 中文：唯一正式设置容器，只读运行态与导航定位，设置动作仍由设置协调器管理。 */
export function SettingsContainer() {
  const location = useLocation();
  const runtime = useMemo(() => getInterviewRuntime(), []);
  const knowledgeDocumentRuntime = useMemo(
    () => getKnowledgeDocumentImportRuntime(),
    []
  );
  const { knowledgeImport } = useKnowledgeDocumentImport(
    knowledgeDocumentRuntime
  );
  const [runtimeView, setRuntimeView] = useState(() =>
    runtime.service.getMainScreenViewState()
  );
  const [appliedNavigationKey, setAppliedNavigationKey] = useState<
    string | null
  >(null);
  const rawTarget: unknown = location.state?.settingsTarget;
  const navigationTarget =
    rawTarget && appliedNavigationKey !== location.key
      ? normalizeSettingsNavigationTarget(rawTarget)
      : null;
  useEffect(
    () =>
      runtime.service.subscribeMainScreenState(state => {
        setRuntimeView(state);
      }),
    [runtime]
  );
  const settingsProps = useSettingScreenState();
  const auth = useAuthSessionSettingsProps();

  return (
    <SettingsWindowChrome
      statusBar={<SettingsStatusBar viewState={runtimeView} />}
      notification={<SettingsNotificationControl />}
    >
      <SettingsView
        {...settingsProps}
        knowledgeImport={knowledgeImport}
        isEmbedded={false}
        hidePageHeader
        sttSwitchLocked={runtimeView.stt.status === 'listening'}
        settingsNavigationTarget={navigationTarget}
        onSettingsNavigationTargetApplied={() =>
          setAppliedNavigationKey(location.key)
        }
        authPanel={
          <div className="settings-account-details">
            <AuthSessionSettingsSection {...auth} />
            {/* 中文：普通账户页只展示单次付款；自动续费区仍保留给开发/沙箱验收。 */}
            <PlanPurchaseSettingsSection
              isAuthenticated={
                auth.state.session.status === 'authenticated' ||
                auth.state.session.status === 'refreshing'
              }
              currentPlanId={auth.state.profile?.planId ?? null}
              onAccountRefresh={auth.onRefresh}
            />
          </div>
        }
      />
    </SettingsWindowChrome>
  );
}
