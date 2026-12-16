// Session task runners for AuthSessionService.
import type {
  AuthProviderCatalogQuery,
  AuthProviderCatalogSnapshot,
  AuthSessionSnapshot,
} from 'shared/auth/types';
import type { Logger } from 'lib/logger/Logger';

import type { AuthFacade } from 'renderer/facade/domain/AuthFacade';
import type { AuthSessionViewState } from './stateStore';
import { createIdleGuidance } from './stateStore';

export const runSessionTask = async (input: {
  task: () => Promise<AuthSessionSnapshot>;
  syncProfileOnAuthenticated: boolean;
  syncProviderCatalogOnAuthenticated?: (
    catalog: AuthProviderCatalogSnapshot
  ) => Promise<void>;
  getProviderCatalogInput?: () => AuthProviderCatalogQuery | undefined;
  facade: AuthFacade;
  getState: () => AuthSessionViewState;
  updateState: (patch: Partial<AuthSessionViewState>) => void;
  handleAuthError: (error: unknown) => AuthSessionViewState;
  logger?: Logger;
  taskName: 'hydrate' | 'login' | 'refresh' | 'logout';
}): Promise<AuthSessionViewState> => {
  const taskStartedAt = Date.now();
  input.updateState({
    isBusy: true,
    error: null,
    guidance: createIdleGuidance(),
  });
  try {
    const session = await input.task();
    input.logger?.info('[auth-session] session task snapshot resolved', {
      task: input.taskName,
      status: session.status,
      sessionId: session.sessionId,
    });
    input.updateState({
      session,
      profile:
        session.status === 'authenticated'
          ? input.getState().profile
          : null,
    });
    if (session.status === 'authenticated' && input.syncProfileOnAuthenticated) {
      if (input.syncProviderCatalogOnAuthenticated) {
        try {
          const catalogQuery = input.getProviderCatalogInput?.();
          input.logger?.info('[auth-session] provider catalog sync begin', {
            task: input.taskName,
            force: catalogQuery?.force === true,
            reason: catalogQuery?.reason ?? 'unknown',
          });
          const catalog = await input.facade.getProviderCatalog(
            catalogQuery
          );
          await input.syncProviderCatalogOnAuthenticated(catalog);
          input.logger?.info('[auth-session] provider catalog sync ok', {
            task: input.taskName,
            aiProviders: catalog.aiProviders.length,
            sttProviders: catalog.sttProviders.length,
            elapsedMs: Date.now() - taskStartedAt,
          });
        } catch {
          input.logger?.warn('[auth-session] provider catalog sync failed', {
            task: input.taskName,
          });
          // Provider catalog sync is best-effort and must not block auth flow.
        }
      }
      input.logger?.info('[auth-session] profile sync begin', {
        task: input.taskName,
      });
      const profile = await input.facade.getProfile();
      input.updateState({
        profile,
      });
      input.logger?.info('[auth-session] profile sync ok', {
        task: input.taskName,
        email: profile.email,
        elapsedMs: Date.now() - taskStartedAt,
      });
    }
    input.updateState({
      isBusy: false,
      error: null,
      guidance: createIdleGuidance(),
    });
  } catch (error) {
    input.logger?.warn('[auth-session] session task failed', {
      task: input.taskName,
    });
    return input.handleAuthError(error);
  }
  return input.getState();
};
