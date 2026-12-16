// Shared state primitives for AuthSessionService.
import type {
  AuthDomainError,
  AuthProfileSnapshot,
  AuthSessionSnapshot,
} from 'shared/auth/types';

export type AuthSessionViewState = {
  session: AuthSessionSnapshot;
  profile: AuthProfileSnapshot | null;
  isBusy: boolean;
  error: AuthDomainError | null;
  guidance: {
    action: 'none' | 'reauth' | 'retry' | 'contact_support';
    message: string | null;
  };
};

export const createInitialSession = (): AuthSessionSnapshot => ({
  status: 'anonymous',
  userId: null,
  sessionId: null,
  deviceId: null,
  accessTokenExpiresAt: null,
  lastAuthAt: null,
});

export const createInitialAuthSessionViewState = (): AuthSessionViewState => ({
  session: createInitialSession(),
  profile: null,
  isBusy: false,
  error: null,
  guidance: {
    action: 'none',
    message: null,
  },
});

export const createIdleGuidance = (): AuthSessionViewState['guidance'] => ({
  action: 'none',
  message: null,
});
