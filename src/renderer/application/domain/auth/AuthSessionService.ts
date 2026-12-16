// Application-layer auth session service consuming only AuthFacade contracts.
import type { Logger } from 'lib/logger/Logger';
import type {
  AuthCredentials,
  RecentCredential,
} from 'shared/auth/secureSession';
import type {
  AuthLoginInput,
  AuthLogoutInput,
  AuthProviderCatalogSnapshot,
  AuthSessionSnapshot,
} from 'shared/auth/types';

import type { ResolveByokCredentialIdFn } from 'renderer/application/domain/providers/byokCredentialResolver';
import { getRuntimeCapabilityAvailabilitySnapshot } from 'renderer/application/runtime/factories/capabilityAvailability';
import { PreloadAuthFacade } from 'renderer/facade/domain/AuthFacade';
import type { AuthFacade } from 'renderer/facade/domain/AuthFacade';
import { normalizeAuthFacadeError } from 'renderer/facade/domain/AuthFacade';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { NotificationCenter } from '../notification/core/NotificationCenter';
import { emitAuthNotification } from './authNotificationBridge';
import type {
  ListProviderModelsFn,
  ResolveByokApiKeyFn,
} from './authSession/byokModelCatalogSync';
import { clearServerManagedCapabilities } from './authSession/capabilitiesCleanup';
import { resolveAuthErrorState } from './authSession/errorHandling';
import { syncProviderCatalogOnAuthenticated } from './authSession/providerCatalogSync';
import {
  type AuthSessionViewState,
  createIdleGuidance,
  createInitialAuthSessionViewState,
  createInitialSession,
} from './authSession/stateStore';
import { runSessionTask } from './authSession/tasks';

export type { AuthSessionViewState } from './authSession/stateStore';

type AuthStateListener = (state: AuthSessionViewState) => void;

/**
 * Emits auth domain state and actions for renderer UI consumers.
 */
export class AuthSessionService {
  private readonly facade: AuthFacade;
  private readonly notificationCenter?: NotificationCenter;
  private readonly logger?: Logger;
  private readonly listProviderModels?: ListProviderModelsFn;
  private readonly resolveByokApiKey?: ResolveByokApiKeyFn;
  private readonly resolveByokCredentialId?: ResolveByokCredentialIdFn;
  private readonly listeners = new Set<AuthStateListener>();
  private state: AuthSessionViewState = createInitialAuthSessionViewState();

  constructor(
    facade: AuthFacade = new PreloadAuthFacade(),
    notificationCenter?: NotificationCenter,
    logger?: Logger,
    dependencies?: {
      listProviderModels?: ListProviderModelsFn;
      /** 中文：按冻结凭据 ID 从安全存储恢复 API Key，不访问设置快照中的明文。 */
      resolveByokApiKey?: ResolveByokApiKeyFn;
      /** 中文：从当前安全档案读取所选 Provider 的非敏感凭据 ID。 */
      resolveByokCredentialId?: ResolveByokCredentialIdFn;
    }
  ) {
    this.facade = facade;
    this.notificationCenter = notificationCenter;
    this.logger = logger;
    this.listProviderModels = dependencies?.listProviderModels;
    this.resolveByokApiKey = dependencies?.resolveByokApiKey;
    this.resolveByokCredentialId = dependencies?.resolveByokCredentialId;
  }

  public getState(): AuthSessionViewState {
    return this.state;
  }

  public subscribe(listener: AuthStateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async hydrateSession(): Promise<AuthSessionViewState> {
    return this.runSessionTask(async () => this.facade.getSessionSnapshot(), {
      syncProfileOnAuthenticated: true,
      forceProviderCatalogFetch: false,
      taskName: 'hydrate',
    });
  }

  public async loginPassword(
    input: AuthLoginInput
  ): Promise<AuthSessionViewState> {
    return this.runSessionTask(async () => this.facade.loginPassword(input), {
      syncProfileOnAuthenticated: true,
      forceProviderCatalogFetch: false,
      taskName: 'login',
    });
  }

  public async refreshSession(): Promise<AuthSessionViewState> {
    return this.runSessionTask(async () => this.facade.refreshSession(), {
      syncProfileOnAuthenticated: true,
      forceProviderCatalogFetch: true,
      taskName: 'refresh',
    });
  }

  public async logout(input?: AuthLogoutInput): Promise<AuthSessionViewState> {
    const sessionId = this.state.session.sessionId;
    return this.runSessionTask(
      async () => {
        await this.facade.logout(input);
        return this.state.session.sessionId === sessionId
          ? createInitialSession()
          : this.state.session;
      },
      {
        syncProfileOnAuthenticated: false,
        forceProviderCatalogFetch: false,
        taskName: 'logout',
      }
    );
  }

  public async loadProfile(): Promise<AuthSessionViewState> {
    this.updateState({
      isBusy: true,
      error: null,
      guidance: createIdleGuidance(),
    });
    try {
      const profile = await this.facade.getProfile();
      this.updateState({
        profile,
        isBusy: false,
        error: null,
        guidance: createIdleGuidance(),
      });
    } catch (error) {
      return this.handleAuthError(error);
    }
    return this.state;
  }

  public async clearSession(): Promise<AuthSessionViewState> {
    const authenticatedUserId =
      this.state.session.status === 'authenticated'
        ? this.state.session.userId
        : null;
    this.updateState({
      isBusy: true,
      error: null,
      guidance: createIdleGuidance(),
    });
    try {
      await this.facade.clearSession();
    } catch (error) {
      return this.handleAuthError(error);
    }
    this.updateState({
      session: createInitialSession(),
      profile: null,
      isBusy: false,
      error: null,
      guidance: createIdleGuidance(),
    });
    clearServerManagedCapabilities({
      captureAuthenticatedSelection: Boolean(authenticatedUserId),
      authenticatedUserId,
    });
    return this.state;
  }

  public async getSavedCredentials(): Promise<AuthCredentials | null> {
    try {
      return await this.facade.getSavedCredentials();
    } catch {
      return null;
    }
  }

  public async getRecentCredentials(): Promise<RecentCredential[]> {
    try {
      return await this.facade.getRecentCredentials();
    } catch {
      return [];
    }
  }

  private async runSessionTask(
    task: () => Promise<AuthSessionSnapshot>,
    options: {
      syncProfileOnAuthenticated: boolean;
      forceProviderCatalogFetch: boolean;
      taskName: 'hydrate' | 'login' | 'refresh' | 'logout';
    }
  ): Promise<AuthSessionViewState> {
    const authenticatedUserId =
      this.state.session.status === 'authenticated'
        ? this.state.session.userId
        : null;
    const startedAt = Date.now();
    this.logger?.info('[auth-session] run task begin', {
      task: options.taskName,
      currentStatus: this.state.session.status,
      forceProviderCatalogFetch: options.forceProviderCatalogFetch,
    });
    const getProviderCatalogInput = () =>
      options.forceProviderCatalogFetch
        ? { force: true, reason: options.taskName }
        : { reason: options.taskName };
    const nextState = await runSessionTask({
      task,
      syncProfileOnAuthenticated: options.syncProfileOnAuthenticated,
      syncProviderCatalogOnAuthenticated:
        this.syncProviderCatalogOnAuthenticated.bind(this),
      getProviderCatalogInput,
      facade: this.facade,
      getState: () => this.state,
      updateState: patch => this.updateState(patch),
      handleAuthError: error => this.handleAuthError(error),
      logger: this.logger,
      taskName: options.taskName,
    });
    if (
      nextState.session.status !== 'authenticated' &&
      nextState.error === null
    ) {
      clearServerManagedCapabilities({
        captureAuthenticatedSelection: Boolean(authenticatedUserId),
        authenticatedUserId,
      });
    }
    const settings = useSettingsStore.getState();
    this.logger?.info('[auth-session] run task settled', {
      task: options.taskName,
      nextStatus: nextState.session.status,
      hasProfile: Boolean(nextState.profile),
      hasError: Boolean(nextState.error),
      aiAvailableProviders: settings.aiAvailableProviders.length,
      aiServerManagedProviders: settings.aiServerManagedProviders.length,
      availableSttProviders: settings.availableProvidersByDomain.stt.length,
      elapsedMs: Date.now() - startedAt,
    });
    return nextState;
  }

  private async syncProviderCatalogOnAuthenticated(
    catalog: AuthProviderCatalogSnapshot
  ): Promise<void> {
    const authenticatedUserId =
      this.state.session.status === 'authenticated'
        ? this.state.session.userId
        : null;
    const settings = useSettingsStore.getState();
    await syncProviderCatalogOnAuthenticated({
      catalog,
      settings,
      getLatestSettings: useSettingsStore.getState,
      authenticatedUserId,
      /** 中文：账户目录不包含本地能力；同步时使用当前 Preload Registry 的真实清单。 */
      runtimeSttServiceKeys:
        getRuntimeCapabilityAvailabilitySnapshot()?.sttServiceKeys ?? [],
      notificationCenter: this.notificationCenter,
      listProviderModels: this.listProviderModels,
      resolveByokApiKey: this.resolveByokApiKey,
      resolveByokCredentialId: this.resolveByokCredentialId,
      logger: this.logger,
    });
  }

  private handleAuthError(error: unknown): AuthSessionViewState {
    const authenticatedUserId =
      this.state.session.status === 'authenticated'
        ? this.state.session.userId
        : null;
    const authError = normalizeAuthFacadeError(error);
    emitAuthNotification(this.notificationCenter, authError, this.logger);
    const resolved = resolveAuthErrorState(authError.code, this.state.session);
    this.updateState({
      session: resolved.session,
      profile: resolved.shouldClearProfile ? null : this.state.profile,
      isBusy: false,
      error: authError,
      guidance: resolved.guidance,
    });
    if (resolved.session.status !== 'authenticated') {
      clearServerManagedCapabilities({
        captureAuthenticatedSelection: Boolean(authenticatedUserId),
        authenticatedUserId,
      });
    }
    return this.state;
  }

  private updateState(patch: Partial<AuthSessionViewState>): void {
    this.state = {
      ...this.state,
      ...patch,
    };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}
