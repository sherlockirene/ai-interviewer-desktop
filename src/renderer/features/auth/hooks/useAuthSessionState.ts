// Hook for consuming application-level auth session state and actions.
import { useCallback, useEffect, useState } from 'react';
import type {
  AuthLoginInput,
  AuthLogoutInput,
} from 'shared/auth/types';
import type { AuthCredentials, RecentCredential } from 'shared/auth/secureSession';

import { getAuthRuntime } from
  'renderer/application/runtime/bootstrap/authRuntime';
import type { AuthSessionViewState } from
  'renderer/application/domain/auth/AuthSessionService';
import type { AuthSessionStateModel } from '../types/auth.types';

/**
 * Subscribes renderer UI to application-level auth session state updates.
 */
export const useAuthSessionState = (): AuthSessionStateModel => {
  const runtime = getAuthRuntime();
  const [state, setState] = useState<AuthSessionViewState>(
    () => runtime.service.getState()
  );

  useEffect(() => {
    const prevStatusRef = { current: runtime.service.getState().session.status };
    const unsubscribe = runtime.service.subscribe((newState) => {
      setState(newState);

      // Check for pending onboarding grant on login
      const prevStatus = prevStatusRef.current;
      prevStatusRef.current = newState.session.status;

      if (prevStatus !== 'authenticated' && newState.session.status === 'authenticated') {
        const pending = localStorage.getItem('pendingOnboardingGrant');
        if (pending === 'true') {
          localStorage.removeItem('pendingOnboardingGrant');
          window.App?.auth?.completeOnboarding().catch((e: unknown) => {
            console.error('Pending onboarding grant failed:', e);
            localStorage.setItem('pendingOnboardingGrant', 'true');
          });
        }
      }
    });
    return () => {
      unsubscribe();
    };
  }, [runtime]);

  const loginPassword = useCallback(
    (input: AuthLoginInput) => runtime.service.loginPassword(input),
    [runtime]
  );

  const refreshSession = useCallback(
    () => runtime.service.refreshSession(),
    [runtime]
  );

  const logout = useCallback(
    (input?: AuthLogoutInput) => runtime.service.logout(input),
    [runtime]
  );

  const loadProfile = useCallback(
    () => runtime.service.loadProfile(),
    [runtime]
  );

  const clearSession = useCallback(
    () => runtime.service.clearSession(),
    [runtime]
  );

  const getSavedCredentials = useCallback(
    (): Promise<AuthCredentials | null> => runtime.service.getSavedCredentials(),
    [runtime]
  );

  const getRecentCredentials = useCallback(
    (): Promise<RecentCredential[]> => runtime.service.getRecentCredentials(),
    [runtime]
  );

  return {
    state,
    loginPassword,
    refreshSession,
    logout,
    loadProfile,
    clearSession,
    getSavedCredentials,
    getRecentCredentials,
  };
};
