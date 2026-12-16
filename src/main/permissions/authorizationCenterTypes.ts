// Shared internal types for AuthorizationCenter modules.
import type {
  AuthorizationCenterResult,
  ProviderSpeechAuthorizationSnapshot,
} from 'shared/permissions/authorizationContract';
import type { PermissionStatus } from 'shared/permissions/types';
import type { MacosSttAuthorizationStatus } from 'shared/stt/types';

export type AuthorizationLane = 'global_mic' | 'provider_speech' | 'screen_capture';

export type SpeechDelegate = {
  getAuthorizationStatus: () => Promise<MacosSttAuthorizationStatus>;
  requestAuthorization: () => Promise<MacosSttAuthorizationStatus>;
};

export type AuthorizationBootstrapState = {
  bootstrapMicPermission: PermissionStatus;
  bootstrapSpeechPermission: ProviderSpeechAuthorizationSnapshot['speechStatus'];
  bootstrapGlobalMicCheck: AuthorizationCenterResult['resultCode'] | null;
  bootstrapProviderSpeechCheck: AuthorizationCenterResult['resultCode'] | null;
};
