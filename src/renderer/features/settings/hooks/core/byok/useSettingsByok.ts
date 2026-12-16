// Unified BYOK state management hook for settings.
import { useCallback, useRef, useState } from 'react';
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import {
  getByokAddProviderFieldBindings,
  getByokAddProviderValidateConfig,
  listByokAddProviderIds,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { SttProviderId } from 'shared/stt/types';
import type { ByokCredentialPersistenceOperation } from '../../validation/provider/byokSecretsPersistence';
import {
  type ByokAddFieldBindingKey,
  type ByokAddProviderId,
  resolveByokAddErrorMessage,
  submitByokAdd,
} from '../orchestrator/settingsCore.byokAdd';
import { readSavedByokCredentialForEdit } from '../orchestrator/settingsCore.byokCredentialEdit';

type ProviderValidationPort = {
  handleValidateOllama: (options: {
    persistMeta?: {
      operation?: ByokCredentialPersistenceOperation;
      credentialId?: string;
      label?: string;
      secretsProfileId?: string;
    };
    persistByok?: boolean;
    configOverride?: {
      ollama?: {
        apiKey?: string;
        baseUrl?: string;
      };
    };
    secretPayloadOverride?: Record<string, string>;
  }) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  validateProvider: (
    providerId: ByokAddProviderId,
    options: {
      persistMeta?: {
        operation?: ByokCredentialPersistenceOperation;
        credentialId?: string;
        label?: string;
        secretsProfileId?: string;
      };
      persistByok: boolean;
    }
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
};

type SttValidationPort = {
  validateSttProviderById: (
    providerId: SttProviderId,
    options?: {
      /** 中文：当前校验要更新或创建的精确凭据档案 ID。 */
      credentialId?: string;
      /** 中文：编辑时冻结的安全存储配置档 ID。 */
      secretsProfileId?: string;
      /** 中文：用于设置页区分凭据档案的用户别名。 */
      credentialLabel?: string;
      /** 中文：本次校验使用的表单凭据，不写入普通设置持久化。 */
      credentialValues?: Readonly<Record<string, unknown>>;
    }
  ) => Promise<{ ok: boolean; errorCode?: string; errorReason?: string }>;
};

type UseSettingsByokInput = {
  // Initial values for BYOK form
  initialOllamaBaseUrl: string;
  /** OpenAI BYOK 表单的初始草稿值；验证成功后才写回运行时配置。 */
  initialOpenAiBaseUrl: string;
  initialVolcengineBaseUrl: string;
  initialAliyunBaseUrl: string;

  // Validation ports
  providerValidation: ProviderValidationPort;
  sttValidation: SttValidationPort;

  // Store actions
  setProviderRuntimeConfigField: (
    providerId: AiProviderId,
    field: 'baseUrl',
    value: string
  ) => void;

  // Callbacks
  onByokKeysRefresh: () => void;
};

type UseSettingsByokResult = {
  // BYOK Add State
  byokAddProvider: ByokAddProviderId;
  byokAddLabel: string;
  byokAddFieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
  byokAddStatus: 'idle' | 'validating' | 'success' | 'error';
  byokAddErrorMessage: string | null;
  /** 中文：正在编辑的安全凭据档案 ID；为空时表示新增。 */
  editingCredentialId: string | null;

  // Setters
  setByokAddProvider: (provider: ByokAddProviderId) => void;
  setByokAddLabel: (label: string) => void;
  setByokAddFieldValue: (
    bindingKey: ByokAddFieldBindingKey,
    value: string
  ) => void;
  setByokAddStatus: (
    status: 'idle' | 'validating' | 'success' | 'error'
  ) => void;
  setByokAddErrorMessage: (message: string | null) => void;

  // Actions
  /** 中文：提交 BYOK 凭据，返回是否验证并保存成功。 */
  handleByokAddSubmit: () => Promise<Awaited<ReturnType<typeof submitByokAdd>>>;
  /** 中文：按卡片绑定的精确凭据档案回填表单，不猜测或回退其他密钥。 */
  handleByokCredentialEdit: (
    /** 中文：卡片提供的能力域、Provider 和精确凭据引用。 */
    target: ByokCredentialEditTarget
  ) => Promise<boolean>;
  /** 中文：退出编辑并清除仍留在渲染器内存中的密钥草稿。 */
  handleByokAddCancel: () => void;
};

/**
 * Unified hook for BYOK (Bring Your Own Key) state management.
 * Combines BYOK add form state with submit handling.
 */
export const useSettingsByok = (
  input: UseSettingsByokInput
): UseSettingsByokResult => {
  const [byokAddProvider, setByokAddProvider] =
    useState<ByokAddProviderId>('openai');
  const [byokAddLabel, setByokAddLabel] = useState('');
  const [editingCredentialId, setEditingCredentialId] = useState<string | null>(
    null
  );
  /** 中文：冻结编辑开始时的安全存储配置档，防止异步期间改写到另一档案。 */
  const [editingSecretsProfileId, setEditingSecretsProfileId] = useState<
    string | null
  >(null);
  const credentialEditRequestId = useRef(0);
  const [byokAddFieldValues, setByokAddFieldValues] = useState<
    Partial<Record<ByokAddFieldBindingKey, string>>
  >({
    'openai.baseUrl': input.initialOpenAiBaseUrl,
    'openai.apiKey': '',
    'ollama.baseUrl': input.initialOllamaBaseUrl,
    'ollama.apiKey': '',
    'volcengine.baseUrl': input.initialVolcengineBaseUrl,
    'volcengine.apiKey': '',
    'aliyun.baseUrl': input.initialAliyunBaseUrl,
    'aliyun.apiKey': '',
  });
  const [byokAddStatus, setByokAddStatus] = useState<
    'idle' | 'validating' | 'success' | 'error'
  >('idle');
  const [byokAddErrorMessage, setByokAddErrorMessage] = useState<string | null>(
    null
  );

  const clearProviderCredentialDraft = (providerId: ByokAddProviderId) => {
    const bindingKeys = getByokAddProviderFieldBindings(providerId).map(
      binding => binding.bindingKey
    );
    setByokAddFieldValues(state => ({
      ...state,
      ...Object.fromEntries(bindingKeys.map(bindingKey => [bindingKey, ''])),
    }));
  };

  const changeByokAddProvider = (
    /** 中文：新增表单即将切换到的 BYOK Provider。 */
    nextProvider: ByokAddProviderId
  ) => {
    if (nextProvider === byokAddProvider) {
      return;
    }
    clearProviderCredentialDraft(byokAddProvider);
    setByokAddProvider(nextProvider);
    setByokAddLabel('');
    setByokAddStatus('idle');
    setByokAddErrorMessage(null);
  };

  const handleByokAddSubmit = async () => {
    setByokAddStatus('validating');
    setByokAddErrorMessage(null);
    /** 中文：在异步验证前冻结用户当前选中的全局安全凭据档案。 */
    const secretsProfileId =
      useSettingsStore.getState().byokActiveProfileId.trim() || 'default';
    let result: Awaited<ReturnType<typeof submitByokAdd>>;
    try {
      result = await submitByokAdd({
        provider: byokAddProvider,
        label: byokAddLabel,
        fieldValues: byokAddFieldValues,
        editingCredentialId,
        editingSecretsProfileId,
        secretsProfileId,
        validateSttProviderById: input.sttValidation.validateSttProviderById,
        validateOllama: input.providerValidation.handleValidateOllama,
        validateProvider: input.providerValidation.validateProvider,
        onPersistSuccess: input.onByokKeysRefresh,
        onApplyOllamaByok: () => {
          input.setProviderRuntimeConfigField(
            'ollama',
            'baseUrl',
            byokAddFieldValues['ollama.baseUrl'] ?? ''
          );
        },
        onApplyOpenAiByok: () => {
          input.setProviderRuntimeConfigField(
            'openai',
            'baseUrl',
            byokAddFieldValues['openai.baseUrl'] ?? ''
          );
        },
        onApplyVolcengineByok: () => {
          input.setProviderRuntimeConfigField(
            'volcengine',
            'baseUrl',
            byokAddFieldValues['volcengine.baseUrl'] ?? ''
          );
        },
        onApplyAliyunByok: () => {
          input.setProviderRuntimeConfigField(
            'aliyun',
            'baseUrl',
            byokAddFieldValues['aliyun.baseUrl'] ?? ''
          );
        },
        resolveErrorMessage: (code, reason) =>
          resolveByokAddErrorMessage({
            messageMap: SETTINGS_PAGE_TEXT.providerSettings.available
              .addByokErrorMessages as Record<string, string>,
            code,
            reason,
          }),
      });
    } catch {
      // 中文：验证或保存发生意外异常时不泄露原始错误/密钥，并退出 validating。
      setByokAddStatus('error');
      setByokAddErrorMessage(
        resolveByokAddErrorMessage({
          messageMap: SETTINGS_PAGE_TEXT.providerSettings.available
            .addByokErrorMessages as Record<string, string>,
          code: 'retryable',
        })
      );
      return {
        ok: false as const,
        message: resolveByokAddErrorMessage({
          messageMap: SETTINGS_PAGE_TEXT.providerSettings.available
            .addByokErrorMessages as Record<string, string>,
          code: 'retryable',
        }),
      };
    }
    if (result.ok) {
      setByokAddStatus('success');
      clearProviderCredentialDraft(byokAddProvider);
      setByokAddLabel('');
      return result;
    }
    setByokAddStatus('error');
    setByokAddErrorMessage(result.message);
    return result;
  };

  const handleByokCredentialEdit = async (
    target: ByokCredentialEditTarget
  ): Promise<boolean> => {
    const requestId = ++credentialEditRequestId.current;
    const logger =
      typeof window === 'undefined' ? undefined : window.App?.logger;
    logger?.info('settings.byok_credential_edit.handler_started', {
      domain: target.domain,
      providerId: target.providerId,
    });
    const logTargetRejected = (
      /** 中文：卡片目标未通过注册表 Provider/能力域校验的原因。 */
      reason: 'provider_not_registered' | 'domain_mismatch'
    ) => {
      logger?.warn('settings.byok_credential_edit.target_rejected', {
        domain: target.domain,
        providerId: target.providerId,
        stage: 'target_validation',
        reason,
      });
    };
    setByokAddErrorMessage(null);
    setByokAddStatus('idle');
    const providerId = target.providerId;
    if (!listByokAddProviderIds().includes(providerId as ByokAddProviderId)) {
      logTargetRejected('provider_not_registered');
      setByokAddStatus('error');
      setByokAddErrorMessage(
        resolveByokAddErrorMessage({
          messageMap: SETTINGS_PAGE_TEXT.providerSettings.available
            .addByokErrorMessages as Record<string, string>,
          code: 'saved_credential_unavailable',
        })
      );
      return false;
    }
    const addProvider = providerId as ByokAddProviderId;
    const config = getByokAddProviderValidateConfig(addProvider);
    const isSttTarget = target.domain === 'stt';
    if (
      config.providerId !== providerId ||
      (config.type === 'stt') !== isSttTarget
    ) {
      logTargetRejected('domain_mismatch');
      setByokAddStatus('error');
      setByokAddErrorMessage(
        resolveByokAddErrorMessage({
          messageMap: SETTINGS_PAGE_TEXT.providerSettings.available
            .addByokErrorMessages as Record<string, string>,
          code: 'saved_credential_unavailable',
        })
      );
      return false;
    }
    const saved = await readSavedByokCredentialForEdit({
      /** 中文：按卡片所属能力域记录安全诊断，不改变凭据解析路径。 */
      domain: target.domain,
      providerId: addProvider,
      credentialId: target.credentialId,
      secretsProfileId: target.secretsProfileId,
    });
    if (credentialEditRequestId.current !== requestId) {
      return false;
    }
    if (!saved) {
      setByokAddStatus('error');
      setByokAddErrorMessage(
        resolveByokAddErrorMessage({
          messageMap: SETTINGS_PAGE_TEXT.providerSettings.available
            .addByokErrorMessages as Record<string, string>,
          code: 'saved_credential_unavailable',
        })
      );
      return false;
    }
    const providerFields = Object.fromEntries(
      getByokAddProviderFieldBindings(addProvider).map(binding => [
        binding.bindingKey,
        saved.credentialValues[binding.field] ?? '',
      ])
    );
    changeByokAddProvider(addProvider);
    setByokAddLabel(target.displayName ?? '');
    setByokAddFieldValues(state => ({ ...state, ...providerFields }));
    setEditingCredentialId(saved.credentialId);
    setEditingSecretsProfileId(saved.secretsProfileId);
    setByokAddStatus('idle');
    setByokAddErrorMessage(null);
    return true;
  };

  const handleByokAddCancel = () => {
    credentialEditRequestId.current += 1;
    clearProviderCredentialDraft(byokAddProvider);
    setEditingCredentialId(null);
    setEditingSecretsProfileId(null);
    setByokAddLabel('');
    setByokAddStatus('idle');
    setByokAddErrorMessage(null);
  };

  const setByokAddFieldValue = useCallback(
    (bindingKey: ByokAddFieldBindingKey, value: string) => {
      setByokAddFieldValues(state => {
        if ((state[bindingKey] ?? '') === value) {
          return state;
        }
        return {
          ...state,
          [bindingKey]: value,
        };
      });
    },
    []
  );

  return {
    byokAddProvider,
    byokAddLabel,
    byokAddFieldValues,
    byokAddStatus,
    byokAddErrorMessage,
    editingCredentialId,
    setByokAddProvider: changeByokAddProvider,
    setByokAddLabel,
    setByokAddFieldValue,
    setByokAddStatus,
    setByokAddErrorMessage,
    handleByokAddSubmit,
    handleByokCredentialEdit,
    handleByokAddCancel,
  };
};
