// Renderer auth facade that bridges application calls to preload auth APIs.
import type {
  AuthDomainError,
  AuthDomainErrorCode,
  AuthLoginInput,
  AuthLogoutInput,
  AuthProviderCatalogQuery,
  AuthProviderCatalogSnapshot,
  AuthProfileSnapshot,
  AuthSessionSnapshot,
} from 'shared/auth/types';
import type { AuthCredentials, RecentCredential } from 'shared/auth/secureSession';

type PreloadAuthApi = {
  loginPassword?: (input: AuthLoginInput) => Promise<AuthSessionSnapshot>;
  refreshSession?: () => Promise<AuthSessionSnapshot>;
  logout?: (input?: AuthLogoutInput) => Promise<{ ok: true }>;
  getProfile?: () => Promise<AuthProfileSnapshot>;
  getProviderCatalog?: (
    input?: AuthProviderCatalogQuery
  ) => Promise<AuthProviderCatalogSnapshot>;
  getSessionSnapshot?: () => Promise<AuthSessionSnapshot>;
  clearSession?: () => Promise<void>;
  getSavedCredentials?: () => Promise<AuthCredentials | null>;
  getRecentCredentials?: () => Promise<RecentCredential[]>;
};

const DOMAIN_CODES: AuthDomainErrorCode[] = [
  'bad_request',
  'invalid_credentials',
  'rate_limited',
  'unauthorized',
  'token_expired',
  'token_invalid',
  'session_revoked',
  'refresh_reused',
  'device_banned',
  'user_banned',
  'network_error',
  'timeout',
  'internal_error',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getApp = () =>
  typeof window === 'undefined' ? undefined : window.App;

const getAppAuthApi = (): PreloadAuthApi | undefined => getApp()?.auth;

const createBridgeMissingError = (): AuthDomainError => ({
  code: 'internal_error',
  message: 'Auth preload bridge is unavailable.',
});

/**
 * Normalizes unknown facade errors into stable auth-domain errors.
 */
export const normalizeAuthFacadeError = (
  error: unknown
): AuthDomainError => {
  if (
    isRecord(error) &&
    typeof error.code === 'string' &&
    DOMAIN_CODES.includes(error.code as AuthDomainErrorCode)
  ) {
    return error as AuthDomainError;
  }
  if (error instanceof Error) {
    return {
      code: 'internal_error',
      message: error.message,
    };
  }
  return createBridgeMissingError();
};

/**
 * Auth facade contract used by renderer application services.
 */
export interface AuthFacade {
  loginPassword(input: AuthLoginInput): Promise<AuthSessionSnapshot>;
  refreshSession(): Promise<AuthSessionSnapshot>;
  logout(input?: AuthLogoutInput): Promise<{ ok: true }>;
  getProfile(): Promise<AuthProfileSnapshot>;
  getProviderCatalog(
    input?: AuthProviderCatalogQuery
  ): Promise<AuthProviderCatalogSnapshot>;
  getSessionSnapshot(): Promise<AuthSessionSnapshot>;
  clearSession(): Promise<void>;
  getSavedCredentials(): Promise<AuthCredentials | null>;
  getRecentCredentials(): Promise<RecentCredential[]>;
}

/**
 * Auth facade backed by preload bridge (`window.App.auth`).
 */
export class PreloadAuthFacade implements AuthFacade {
  public async loginPassword(
    input: AuthLoginInput
  ): Promise<AuthSessionSnapshot> {
    const api = getAppAuthApi();
    if (!api?.loginPassword) {
      throw createBridgeMissingError();
    }
    try {
      return await api.loginPassword(input);
    } catch (error) {
      throw normalizeAuthFacadeError(error);
    }
  }

  public async refreshSession(): Promise<AuthSessionSnapshot> {
    const api = getAppAuthApi();
    if (!api?.refreshSession) {
      throw createBridgeMissingError();
    }
    try {
      return await api.refreshSession();
    } catch (error) {
      throw normalizeAuthFacadeError(error);
    }
  }

  public async logout(input?: AuthLogoutInput): Promise<{ ok: true }> {
    const api = getAppAuthApi();
    if (!api?.logout) {
      throw createBridgeMissingError();
    }
    try {
      return await api.logout(input);
    } catch (error) {
      throw normalizeAuthFacadeError(error);
    }
  }

  public async getProfile(): Promise<AuthProfileSnapshot> {
    const api = getAppAuthApi();
    if (!api?.getProfile) {
      throw createBridgeMissingError();
    }
    try {
      return await api.getProfile();
    } catch (error) {
      throw normalizeAuthFacadeError(error);
    }
  }

  public async getProviderCatalog(
    input?: AuthProviderCatalogQuery
  ): Promise<AuthProviderCatalogSnapshot> {
    const api = getAppAuthApi();
    if (!api?.getProviderCatalog) {
      throw createBridgeMissingError();
    }
    try {
      return await api.getProviderCatalog(input);
    } catch (error) {
      throw normalizeAuthFacadeError(error);
    }
  }

  public async getSessionSnapshot(): Promise<AuthSessionSnapshot> {
    const api = getAppAuthApi();
    if (!api?.getSessionSnapshot) {
      throw createBridgeMissingError();
    }
    try {
      return await api.getSessionSnapshot();
    } catch (error) {
      throw normalizeAuthFacadeError(error);
    }
  }

  public async clearSession(): Promise<void> {
    const api = getAppAuthApi();
    if (!api?.clearSession) {
      throw createBridgeMissingError();
    }
    try {
      await api.clearSession();
    } catch (error) {
      throw normalizeAuthFacadeError(error);
    }
  }

  public async getSavedCredentials(): Promise<AuthCredentials | null> {
    const api = getAppAuthApi();
    if (!api?.getSavedCredentials) {
      return null;
    }
    try {
      return await api.getSavedCredentials();
    } catch {
      return null;
    }
  }

  public async getRecentCredentials(): Promise<RecentCredential[]> {
    const api = getAppAuthApi();
    if (!api?.getRecentCredentials) {
      return [];
    }
    try {
      return await api.getRecentCredentials();
    } catch {
      return [];
    }
  }
}

/**
 * Thin adapter that forwards auth operations to the underlying facade port.
 */
export class AuthFacadeAdapter implements AuthFacade {
  private readonly port: AuthFacade;

  constructor(port: AuthFacade) {
    this.port = port;
  }

  public loginPassword(
    input: AuthLoginInput
  ): Promise<AuthSessionSnapshot> {
    return this.port.loginPassword(input);
  }

  public refreshSession(): Promise<AuthSessionSnapshot> {
    return this.port.refreshSession();
  }

  public logout(input?: AuthLogoutInput): Promise<{ ok: true }> {
    return this.port.logout(input);
  }

  public getProfile(): Promise<AuthProfileSnapshot> {
    return this.port.getProfile();
  }

  public getProviderCatalog(
    input?: AuthProviderCatalogQuery
  ): Promise<AuthProviderCatalogSnapshot> {
    return this.port.getProviderCatalog(input);
  }

  public getSessionSnapshot(): Promise<AuthSessionSnapshot> {
    return this.port.getSessionSnapshot();
  }

  public clearSession(): Promise<void> {
    return this.port.clearSession();
  }

  public getSavedCredentials(): Promise<AuthCredentials | null> {
    return this.port.getSavedCredentials();
  }

  public getRecentCredentials(): Promise<RecentCredential[]> {
    return this.port.getRecentCredentials();
  }
}
