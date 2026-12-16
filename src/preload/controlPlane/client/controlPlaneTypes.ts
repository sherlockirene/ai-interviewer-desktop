import type { AppError } from 'shared/appError';

export type RefreshSessionOnce = () => Promise<unknown>;

export type ControlPlaneAuthStore = {
  getTokenState: () => { accessToken: string } | null;
  getSnapshot: () => { deviceId?: string | null };
};

export type ControlPlaneHeaders = {
  Authorization: string;
  'x-device-id'?: string;
};

export type ControlPlaneAttempt = {
  headers: ControlPlaneHeaders;
  attempt: 1 | 2;
};

export type ControlPlaneRequestInput<T> = {
  /** 中文：取消尚未完成的控制面网络请求；结算收口不会复用该信号。 */
  signal?: AbortSignal;
  operationName: string;
  execute: (attempt: ControlPlaneAttempt) => Promise<T>;
  shouldRefreshResult?: (result: T) => boolean;
};

export type ControlPlaneClient = {
  request: <T>(input: ControlPlaneRequestInput<T>) => Promise<T>;
};

export type ControlPlaneRequestExecutor = Pick<ControlPlaneClient, 'request'>;

export type ControlPlaneClientDeps = {
  authStore?: ControlPlaneAuthStore;
  refreshSessionOnce: RefreshSessionOnce;
};

export type AuthRequiredError = AppError & {
  reason: 'auth_required';
};
