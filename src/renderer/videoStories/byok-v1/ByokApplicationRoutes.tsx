import { useMemo } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { createInitialAuthSessionViewState } from 'renderer/application/domain/auth/authSession/stateStore';
import {
  AuthSessionSettingsSection,
  type AuthSessionSettingsSectionProps,
} from 'renderer/features/auth/ui/AuthSessionSettingsSection';
import { SettingsPage } from 'renderer/features/settings/ui/SettingsPage';
import { SettingsAccountEntry } from 'renderer/features/settings/ui/SettingsPage/SettingsAccountEntry';
import { PickerPresentationProvider } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/PickerPresentationContext';
import type { SettingsPageProps } from 'renderer/features/settings/ui/SettingsPage/types/SettingsPage.types';
import {
  MainScreenJourneyView,
  type MainScreenJourneyViewProps,
} from 'renderer/videoStories/interview/journey-v1/MainScreenJourneyView';
import type { ByokStoryStage } from './byokStoryStages';

type NavigationMode = 'stage' | 'real';
type MainScreenProps = Omit<
  MainScreenJourneyViewProps,
  'accountEntry' | 'onOpenSettings'
>;

export interface ByokApplicationRoutesProps {
  stage: ByokStoryStage;
  navigationMode: NavigationMode;
  settingsProps: SettingsPageProps;
  mainScreenProps: MainScreenProps;
}

const noop = () => undefined;

const createDemoAuthProps = (): AuthSessionSettingsSectionProps => ({
  state: createInitialAuthSessionViewState(),
  onLoginPassword: async () => false,
  onRefresh: noop,
  onLogout: noop,
});

const ByokSettingsRoute = ({
  settingsProps,
}: {
  settingsProps: SettingsPageProps;
}) => {
  const auth = useMemo(createDemoAuthProps, []);

  return (
    <PickerPresentationProvider value="visible-options">
      <div
        className="dark h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100"
        data-ui-theme=""
        data-theme-mode="dark"
        data-theme-accent="blue"
        data-video-story-root="interview.byok.v1"
        data-testid="e06-byok-settings"
        data-modal-mount
        style={{ colorScheme: 'dark' }}
      >
        <SettingsPage
          {...settingsProps}
          authPanel={<AuthSessionSettingsSection {...auth} />}
        />
      </div>
    </PickerPresentationProvider>
  );
};

const isSettingsStage = (stage: ByokStoryStage): boolean =>
  stage === 'settings-home' ||
  stage === 'ai-services' ||
  stage === 'credential-form' ||
  stage === 'credential-provider-menu' ||
  stage === 'credential-provider-selected' ||
  stage === 'credential-key-entered' ||
  stage === 'credential-validating' ||
  stage === 'credential-saved' ||
  stage === 'credential-closed' ||
  stage === 'model-picker-open' ||
  stage === 'model-selected';

const ByokHomeRoute = ({
  mainScreenProps,
}: {
  mainScreenProps: MainScreenProps;
}) => {
  const navigate = useNavigate();
  const auth = useMemo(createDemoAuthProps, []);

  return (
    <div
      className="dark h-screen w-screen overflow-hidden bg-[#171a20] text-zinc-100"
      data-ui-theme=""
      data-theme-mode="dark"
      data-theme-accent="blue"
      data-video-story-root="interview.byok.v1"
      data-testid="e06-byok-interview"
      style={{ colorScheme: 'dark' }}
    >
      <MainScreenJourneyView
        {...mainScreenProps}
        accountEntry={
          <SettingsAccountEntry
            auth={auth}
            summary="plan"
            onOpenSettings={() => navigate('/settings')}
          />
        }
      />
    </div>
  );
};

export const ByokApplicationRoutes = ({
  stage,
  navigationMode,
  settingsProps,
  mainScreenProps,
}: ByokApplicationRoutesProps) => {
  const stageLocation = isSettingsStage(stage) ? '/settings' : '/';

  return (
    <Routes location={navigationMode === 'stage' ? stageLocation : undefined}>
      <Route
        path="/"
        element={<ByokHomeRoute mainScreenProps={mainScreenProps} />}
      />
      <Route
        path="/settings"
        element={<ByokSettingsRoute settingsProps={settingsProps} />}
      />
    </Routes>
  );
};
