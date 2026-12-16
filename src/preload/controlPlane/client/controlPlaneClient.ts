// Authenticated control-plane client with shared refresh and one replay.
import {
  asAppError,
  isRefreshableControlPlaneError,
} from './controlPlaneError';
import type {
  AuthRequiredError,
  ControlPlaneAttempt,
  ControlPlaneClient,
  ControlPlaneClientDeps,
  ControlPlaneHeaders,
  ControlPlaneRequestInput,
} from './controlPlaneTypes';

const buildAuthHeaders = (
  deps: ControlPlaneClientDeps
): ControlPlaneHeaders => {
  const tokenState = deps.authStore?.getTokenState();
  const session = deps.authStore?.getSnapshot();
  if (!tokenState?.accessToken) {
    throw {
      code: 'permission_denied',
      reason: 'auth_required',
    } satisfies AuthRequiredError;
  }

  const headers: ControlPlaneHeaders = {
    Authorization: `Bearer ${tokenState.accessToken}`,
  };
  if (session?.deviceId) {
    headers['x-device-id'] = session.deviceId;
  }
  return headers;
};

export const createControlPlaneClient = (
  deps: ControlPlaneClientDeps
): ControlPlaneClient => {
  let refreshInFlight: Promise<unknown> | null = null;

  const refreshOnce = async (): Promise<void> => {
    if (!refreshInFlight) {
      refreshInFlight = deps.refreshSessionOnce().finally(() => {
        refreshInFlight = null;
      });
    }
    await refreshInFlight;
  };

  const runAttempt = async <T>(
    input: ControlPlaneRequestInput<T>,
    attempt: 1 | 2
  ): Promise<T> => {
    if (input.signal?.aborted) {
      throw new DOMException('Control-plane request cancelled', 'AbortError');
    }
    const requestAttempt: ControlPlaneAttempt = {
      headers: buildAuthHeaders(deps),
      attempt,
    };
    return input.execute(requestAttempt);
  };

  return {
    request: async <T>(input: ControlPlaneRequestInput<T>): Promise<T> => {
      try {
        const first = await runAttempt(input, 1);
        if (!input.shouldRefreshResult?.(first)) {
          return first;
        }
      } catch (error) {
        const appError = asAppError(error);
        if (!isRefreshableControlPlaneError(appError ?? undefined)) {
          throw error;
        }
      }

      if (input.signal?.aborted) {
        throw new DOMException('Control-plane request cancelled', 'AbortError');
      }
      await refreshOnce();
      if (input.signal?.aborted) {
        throw new DOMException('Control-plane request cancelled', 'AbortError');
      }
      return runAttempt(input, 2);
    },
  };
};
