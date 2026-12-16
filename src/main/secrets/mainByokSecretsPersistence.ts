import { readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
// Main-process secure persistence for BYOK secret state.
import { app, safeStorage } from 'electron';
import {
  ByokSecretsStoreError,
  createByokSecretsError,
} from './byokSecretsErrors';
import {
  BYOK_SECRETS_FILE,
  normalizeByokSecretsState,
} from './byokSecretsSchemaFns';
import type { ByokSecretsStateV3 } from './byokSecretsTypes';
import { recordSafeStorageDiagnostic } from './safeStorageDiagnostic';

const resolveByokSecretsFilePath = (): string =>
  join(app.getPath('userData'), BYOK_SECRETS_FILE);

/** 中文：仅开发模式允许从当前用户数据目录的 debug 子目录加载本机 Ollama 测试凭据。 */
const resolveInterviewByokFixturePath = (): string | null => {
  const configuredPath = process.env.INTERVIEW_REAL_BYOK_FIXTURE_FILE?.trim();
  if (!configuredPath) return null;
  if (process.env.NODE_ENV !== 'development') {
    throw createByokSecretsError(
      'invalid_args',
      'local interview credential fixture requires development mode'
    );
  }
  const debugDirectory = resolve(app.getPath('userData'), 'debug');
  const fixturePath = resolve(configuredPath);
  const relativePath = relative(debugDirectory, fixturePath);
  if (
    !relativePath ||
    relativePath.startsWith('..') ||
    isAbsolute(relativePath)
  ) {
    throw createByokSecretsError(
      'invalid_args',
      'local interview credential fixture must stay in the debug directory'
    );
  }
  return fixturePath;
};

/** 中文：拒绝夹具携带云端地址、其他 Provider 或非空 API Key。 */
const assertSafeInterviewByokFixture = (
  /** 中文：从一次性调试夹具解析并规范化的 BYOK 状态。 */
  state: ByokSecretsStateV3
): ByokSecretsStateV3 => {
  const profiles = Object.values(state.profiles);
  if (profiles.length === 0) {
    throw createByokSecretsError(
      'invalid_args',
      'empty local interview fixture'
    );
  }
  for (const profile of profiles) {
    const providerIds = Object.keys(profile.providers);
    if (providerIds.length !== 1 || providerIds[0] !== 'ollama') {
      throw createByokSecretsError(
        'invalid_args',
        'local interview fixture only supports Ollama'
      );
    }
    const credentials = Object.values(profile.providers.ollama.byokCredentials);
    if (credentials.length === 0) {
      throw createByokSecretsError(
        'invalid_args',
        'empty local Ollama fixture'
      );
    }
    for (const credential of credentials) {
      const endpoint = new URL(credential.payload.baseUrl ?? '');
      if (
        endpoint.protocol !== 'http:' ||
        !['localhost', '127.0.0.1', '::1'].includes(
          endpoint.hostname.toLowerCase()
        ) ||
        endpoint.username ||
        endpoint.password ||
        (credential.payload.apiKey ?? '').trim() !== '' ||
        Object.keys(credential.payload).some(
          field => !['apiKey', 'baseUrl'].includes(field)
        )
      ) {
        throw createByokSecretsError(
          'invalid_args',
          'local interview fixture must contain only an empty API Key and a loopback Ollama URL'
        );
      }
    }
  }
  return state;
};

/** 中文：仅将底层明确报告文件不存在视为首次启动的空凭据库。 */
const isMissingByokSecretsFile = (
  /** 中文：读取凭据文件时抛出的底层错误。 */
  error: unknown
): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 'ENOENT';

// 中文注释：统一在持久化入口检查系统加密能力，避免明文回退。
export const ensureByokEncryptionAvailable = () => {
  recordSafeStorageDiagnostic(undefined, {
    module: 'byok',
    operation: 'availability',
  });
  if (!safeStorage.isEncryptionAvailable()) {
    throw createByokSecretsError(
      'encryption_unavailable',
      'safeStorage encryption unavailable'
    );
  }
};

export const loadMainByokSecretsState = async (
  /** 中文：只允许 Ollama 运行时解析在本机实测中读取临时凭据夹具。 */
  options: { allowLocalOllamaInterviewFixture?: boolean } = {}
): Promise<ByokSecretsStateV3> => {
  const interviewFixturePath = options.allowLocalOllamaInterviewFixture
    ? resolveInterviewByokFixturePath()
    : null;
  if (interviewFixturePath) {
    try {
      const serializedFixture = await readFile(interviewFixturePath, 'utf8');
      const parsedFixture = JSON.parse(serializedFixture) as unknown;
      return assertSafeInterviewByokFixture(
        normalizeByokSecretsState(parsedFixture)
      );
    } catch (error) {
      if (error instanceof ByokSecretsStoreError) throw error;
      throw createByokSecretsError(
        'io_error',
        'failed to read local interview credential fixture'
      );
    }
  }
  ensureByokEncryptionAvailable();
  let encoded: string;
  try {
    encoded = await readFile(resolveByokSecretsFilePath(), 'utf8');
  } catch (error) {
    if (isMissingByokSecretsFile(error)) {
      return normalizeByokSecretsState(null);
    }
    throw createByokSecretsError('io_error', 'failed to read byok secrets');
  }

  try {
    recordSafeStorageDiagnostic(undefined, {
      module: 'byok',
      operation: 'decrypt',
    });
    const encrypted = Buffer.from(encoded, 'base64');
    const decrypted = safeStorage.decryptString(encrypted);
    const parsed = JSON.parse(decrypted) as unknown;
    return normalizeByokSecretsState(parsed);
  } catch {
    throw createByokSecretsError('io_error', 'failed to decrypt byok secrets');
  }
};

export const saveMainByokSecretsState = async (
  state: ByokSecretsStateV3
): Promise<void> => {
  ensureByokEncryptionAvailable();
  try {
    recordSafeStorageDiagnostic(undefined, {
      module: 'byok',
      operation: 'encrypt',
    });
    const normalized = normalizeByokSecretsState(state);
    const serialized = JSON.stringify(normalized);
    const encrypted = safeStorage.encryptString(serialized);
    await writeFile(
      resolveByokSecretsFilePath(),
      encrypted.toString('base64'),
      'utf8'
    );
  } catch (error) {
    if (error instanceof ByokSecretsStoreError) {
      throw error;
    }
    throw createByokSecretsError('io_error', 'failed to save byok secrets');
  }
};
