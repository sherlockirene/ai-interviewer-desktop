import type { Logger } from 'lib/logger/Logger';
// 中文：只通过安全凭据 API 加载指定 BYOK 档案的编辑草稿。
import {
  type ByokAddProviderId,
  getByokAddProviderFieldBindings,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';

const BYOK_READ_ERROR_CODES = new Set([
  'encryption_unavailable',
  'invalid_args',
  'io_error',
  'not_found',
  'already_exists',
]);

type ByokCredentialEditDomain = 'ai' | 'embedding' | 'stt' | 'tts';

type ByokCredentialEditReadStage =
  | 'api_unavailable'
  | 'credential_reference'
  | 'credential_list'
  | 'credential_match'
  | 'field_read';

const resolveSafeErrorCode = (error: unknown): string => {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : 'unknown';
  return BYOK_READ_ERROR_CODES.has(code) ? code : 'unknown';
};

/** 中文：凭据编辑最小接口；默认列表不包含明文，明文仅按字段显式读取。 */
export type ByokCredentialEditSecretsApi = {
  /** 中文：列举指定 Provider 的非敏感凭据摘要。 */
  listCredentialSummaries: (
    /** 中文：待编辑凭据所属 Provider。 */
    providerId: string,
    /** 中文：安全存储配置档 ID。 */
    profileId: string
  ) => Promise<Array<{ credentialId: string }>>;
  /** 中文：只有用户明确选择某凭据编辑后才逐字段读取秘密。 */
  revealCredentialField: (
    /** 中文：待编辑凭据所属 Provider。 */
    providerId: string,
    /** 中文：卡片 Binding 精确引用的凭据 ID。 */
    credentialId: string,
    /** 中文：由 Provider 声明的凭据字段名。 */
    field: string,
    /** 中文：安全存储配置档 ID。 */
    profileId: string
  ) => Promise<{ value: string }>;
};

/** 中文：精确读取一个 BYOK 凭据供通用编辑弹窗使用，不读取或返回其他档案。 */
export const readSavedByokCredentialForEdit = async (input: {
  /** 中文：当前卡片所属能力域，仅用于诊断，不参与凭据选择。 */
  domain: ByokCredentialEditDomain;
  /** 中文：编辑目标所属 Provider，必须存在于 BYOK Provider 注册表。 */
  providerId: ByokAddProviderId;
  /** 中文：所有能力卡片当前绑定的安全凭据 ID。 */
  credentialId?: string;
  /** 中文：所有能力卡片当前 Binding 冻结的安全存储档案 ID。 */
  secretsProfileId?: string;
  /** 中文：测试可替换安全存储 API；生产从 Preload 获取。 */
  api?: ByokCredentialEditSecretsApi;
  /** 中文：可注入的安全日志接口；日志严禁包含凭据值、ID 或错误原文。 */
  logger?: Pick<Logger, 'info' | 'warn'>;
}): Promise<{
  /** 中文：安全存储中的原始凭据 ID；编辑提交时保持不变。 */
  credentialId: string;
  /** 中文：读取时所在的安全凭据配置档；提交更新时必须保持此身份。 */
  secretsProfileId: string;
  /** 中文：按 Provider 字段声明读取的短暂编辑草稿，不写普通设置。 */
  credentialValues: Record<string, string>;
} | null> => {
  const api =
    input.api ??
    (typeof window === 'undefined'
      ? undefined
      : (window.App?.byokSecrets as ByokCredentialEditSecretsApi | undefined));
  const logger =
    input.logger ??
    (typeof window === 'undefined' ? undefined : window.App?.logger);
  const logFailure = (
    /** 中文：读取失败所在的安全操作阶段。 */
    stage: ByokCredentialEditReadStage,
    /** 中文：经白名单过滤后的错误码，不记录异常对象或错误原文。 */
    errorCode?: string
  ) => {
    logger?.warn('settings.byok_credential_edit.read_failed', {
      domain: input.domain,
      providerId: input.providerId,
      stage,
      ...(errorCode ? { errorCode } : {}),
    });
  };
  logger?.info('settings.byok_credential_edit.read_started', {
    domain: input.domain,
    providerId: input.providerId,
  });
  const credentialId = input.credentialId?.trim() ?? '';
  const profileId = input.secretsProfileId?.trim() ?? '';
  if (
    !api ||
    typeof api.listCredentialSummaries !== 'function' ||
    typeof api.revealCredentialField !== 'function'
  ) {
    logFailure('api_unavailable');
    return null;
  }
  if (!credentialId || !profileId) {
    logFailure('credential_reference');
    return null;
  }

  let stage: ByokCredentialEditReadStage = 'credential_list';
  try {
    const summaries = await api.listCredentialSummaries(
      input.providerId,
      profileId
    );
    stage = 'credential_match';
    if (!summaries.some(summary => summary.credentialId === credentialId)) {
      logFailure(stage, 'not_found');
      return null;
    }
    const fields = getByokAddProviderFieldBindings(input.providerId);
    stage = 'field_read';
    const values = await Promise.all(
      fields.map(async binding => {
        try {
          const result = await api.revealCredentialField(
            input.providerId,
            credentialId,
            binding.field,
            profileId
          );
          return [binding.field, result.value] as const;
        } catch (error) {
          const code =
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            typeof (error as { code?: unknown }).code === 'string'
              ? (error as { code: string }).code
              : undefined;
          if (code === 'not_found') {
            // 中文：确实没有保存的字段时显示为空，供用户补填；不读取其他档案。
            return [binding.field, ''] as const;
          }
          // 中文：存储、权限或 IPC 错误必须终止编辑，不能伪装成空值并误覆盖。
          throw error;
        }
      })
    );
    logger?.info('settings.byok_credential_edit.read_succeeded', {
      domain: input.domain,
      providerId: input.providerId,
      fieldCount: values.length,
    });
    return {
      credentialId,
      secretsProfileId: profileId,
      credentialValues: Object.fromEntries(values),
    };
  } catch (error) {
    logFailure(stage, resolveSafeErrorCode(error));
    return null;
  }
};
