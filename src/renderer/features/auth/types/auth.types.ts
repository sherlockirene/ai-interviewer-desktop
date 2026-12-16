import type {
  AuthLoginInput,
  AuthLogoutInput,
} from 'shared/auth/types';
import type { AuthCredentials, RecentCredential } from 'shared/auth/secureSession';
import type { AuthSessionViewState } from
  'renderer/application/domain/auth/AuthSessionService';

export type AuthSessionActions = {
  loginPassword: (input: AuthLoginInput) => Promise<AuthSessionViewState>;
  refreshSession: () => Promise<AuthSessionViewState>;
  logout: (input?: AuthLogoutInput) => Promise<AuthSessionViewState>;
  loadProfile: () => Promise<AuthSessionViewState>;
  clearSession: () => Promise<AuthSessionViewState>;
  getSavedCredentials: () => Promise<AuthCredentials | null>;
  getRecentCredentials: () => Promise<RecentCredential[]>;
};

export type AuthSessionStateModel = {
  state: AuthSessionViewState;
} & AuthSessionActions;