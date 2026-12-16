// Auth preload configuration helpers for API base URL and timeouts.

const DEFAULT_AUTH_API_BASE_URL = 'https://api.simpleloop.cn';

export const AUTH_TIMEOUT_MS = {
  login: 10_000,
  refresh: 10_000,
  logout: 10_000,
  profile: 8_000,
} as const;

const trimTrailingSlash = (value: string): string =>
  value.endsWith('/') ? value.slice(0, -1) : value;

/**
 * Resolves backend base URL for auth/profile calls from environment.
 */
export const resolveAuthApiBaseUrl = (): string => {
  const configured =
    process.env.API_BASE_URL?.trim() ||
    process.env.BACKEND_URL?.trim() ||
    DEFAULT_AUTH_API_BASE_URL;
  return trimTrailingSlash(configured);
};
