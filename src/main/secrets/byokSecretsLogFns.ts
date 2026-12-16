// Redacted logging helpers for BYOK secret operations.
import type { Logger } from 'lib/logger/Logger';
import { ByokSecretsStoreError } from './byokSecretsErrors';

export type ByokOperationMeta = {
  /** 中文：当前凭据管理操作名称。 */
  op: string;
  /** 中文：本次操作涉及的 Provider。 */
  providerId?: string;
  /** 中文：本次操作涉及的凭据 ID；日志脱敏器会隐藏该字段。 */
  credentialId?: string;
  /** 中文：凭据所在的安全配置档。 */
  profileId?: string;
  [key: string]: unknown;
};

type ByokLogLayer = 'main' | 'ipc';

const SENSITIVE_FIELD_PATTERN = /apikey|secret|token|authorization|credential/i;

const MUTATION_OPS = new Set([
  'saveState',
  'addProfile',
  'renameProfile',
  'removeProfile',
  'createCredentialPayload',
  'updateCredentialPayload',
  'removeCredential',
  'setLastUsedCredentialId',
]);

const SNAPSHOT_OPS = new Set([
  'listProfiles',
  'listCredentialSummaries',
  'listProfileProviderSnapshots',
]);

const DEDUPE_WINDOW_MS = 4000;
const recentSuccessLogAt = new Map<string, number>();

const buildMetaSignature = (meta: Record<string, unknown>): string => {
  const sorted = Object.keys(meta)
    .sort()
    .map(key => [key, meta[key]]);
  return JSON.stringify(sorted);
};

const shouldLogSuccess = (
  layer: ByokLogLayer,
  meta: ByokOperationMeta
): boolean => {
  if (MUTATION_OPS.has(meta.op)) {
    return true;
  }
  if (layer === 'ipc') {
    return false;
  }
  if (!SNAPSHOT_OPS.has(meta.op)) {
    return false;
  }
  const now = Date.now();
  const signature = `${meta.op}:${buildMetaSignature(meta)}`;
  const lastAt = recentSuccessLogAt.get(signature) ?? 0;
  if (now - lastAt < DEDUPE_WINDOW_MS) {
    return false;
  }
  recentSuccessLogAt.set(signature, now);
  return true;
};

const isExpectedNotFound = (meta: ByokOperationMeta, code: string): boolean =>
  code === 'not_found' && meta.op === 'revealCredentialField';

const resolveErrorCode = (error: unknown): string => {
  if (error instanceof ByokSecretsStoreError) {
    return error.code;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }
  return 'io_error';
};

const redactSensitiveLogPayload = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(item => redactSensitiveLogPayload(item));
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_FIELD_PATTERN.test(key)) {
        result[key] = '[REDACTED]';
        continue;
      }
      result[key] = redactSensitiveLogPayload(item);
    }
    return result;
  }
  return value;
};

export const redactByokLogMeta = <T extends Record<string, unknown>>(
  meta: T
): T => redactSensitiveLogPayload(meta) as T;

export const logByokOperationOk = (
  logger: Logger | undefined,
  meta: ByokOperationMeta,
  layer: ByokLogLayer = 'main'
) => {
  if (!shouldLogSuccess(layer, meta)) {
    return;
  }
  const redactedMeta = redactByokLogMeta(meta);
  logger?.info('[byok-secrets] operation ok', {
    ...redactedMeta,
    ok: true,
  });
};

export const logByokOperationFailed = (
  logger: Logger | undefined,
  meta: ByokOperationMeta,
  error: unknown,
  layer: ByokLogLayer = 'main'
) => {
  const code = resolveErrorCode(error);
  const redactedMeta = redactByokLogMeta(meta);
  const payload = {
    ...redactedMeta,
    ok: false,
    errCode: code,
  };
  if (isExpectedNotFound(meta, code)) {
    const logMessage =
      layer === 'ipc'
        ? '[byok-secrets:ipc] operation expected-miss'
        : '[byok-secrets] operation expected-miss';
    logger?.info(logMessage, payload);
    return;
  }
  const logMessage =
    layer === 'ipc'
      ? '[byok-secrets:ipc] operation failed'
      : '[byok-secrets] operation failed';
  logger?.warn(logMessage, {
    ...payload,
  });
};
