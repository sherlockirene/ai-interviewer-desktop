// Hook effects for STT validation state synchronization.
import { useEffect } from 'react';

import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createLocalSttCapabilityBindingsToUpsert } from 'shared/stt/localCapabilityBindings';
import type { SttProviderId } from 'shared/stt/types';

import { LOCAL_PROVIDER_IDS_BY_DOMAIN } from 'renderer/features/settings/model/providerDomainRegistry';
import { isSameProviderSet } from 'renderer/features/settings/utils/providerSet';
import {
  buildValidationStateFromAvailableProviders,
  resolveInitialValidationProvider,
} from 'renderer/features/settings/utils/sttValidationDerived';
import type {
  SttValidationProvider,
  SttValidationState,
} from '../shared/useSttValidation.types';

type UseSttValidationEffectsInput = {
  isMacPlatform: boolean;
  sttProvider: SttProviderId | null;
  sttAvailableProviders: SttProviderId[];
  /** 中文：设置单例中已经存在的完整 STT Binding。 */
  capabilityBindingsById: Readonly<Record<string, CapabilityBinding>>;
  /** 中文：Preload Registry 当前实际注册的 STT Provider:Service 复合键。 */
  runtimeSttServiceKeys: readonly string[];
  sttLastValidatedAt: Record<SttProviderId, number | null>;
  setSttValidationProvider: (value: SttValidationProvider) => void;
  /** 中文：将平台能力变化同步到 STT 能力域。 */
  setAvailableProviders: (value: SttProviderId[]) => void;
  /** 中文：清除 STT 正式能力选择，避免回退到旧的 Provider 字段。 */
  clearCapabilitySelection: () => void;
  setSttLastValidatedAt: (value: Record<SttProviderId, number | null>) => void;
  setSttValidationState: (
    value:
      | SttValidationState
      | ((value: SttValidationState) => SttValidationState)
  ) => void;
  /** 中文：把声明和运行时共同确认的本地 Service 写入正式 Binding。 */
  upsertCapabilityBinding: (binding: CapabilityBinding) => void;
};

export const useSttValidationEffects = (
  input: UseSttValidationEffectsInput
) => {
  const {
    isMacPlatform,
    sttProvider,
    sttAvailableProviders,
    capabilityBindingsById,
    runtimeSttServiceKeys,
    setSttValidationProvider,
    setAvailableProviders,
    clearCapabilitySelection,
    setSttLastValidatedAt,
    setSttValidationState,
    sttLastValidatedAt,
    upsertCapabilityBinding,
  } = input;

  useEffect(() => {
    setSttLastValidatedAt(sttLastValidatedAt);
  }, [sttLastValidatedAt, setSttLastValidatedAt]);

  useEffect(() => {
    setSttValidationProvider(resolveInitialValidationProvider(sttProvider));
  }, [sttProvider, setSttValidationProvider]);

  useEffect(() => {
    const nextProviders: SttProviderId[] = Array.from(
      new Set<SttProviderId>([
        ...sttAvailableProviders.filter(
          providerId => isMacPlatform || providerId !== 'macos'
        ),
        ...LOCAL_PROVIDER_IDS_BY_DOMAIN.stt.filter(
          providerId => isMacPlatform || providerId !== 'macos'
        ),
      ])
    );
    if (!isSameProviderSet(nextProviders, sttAvailableProviders)) {
      setAvailableProviders(nextProviders);
    }
    for (const binding of createLocalSttCapabilityBindingsToUpsert({
      /** 中文：只为当前设置层可见的 Provider 创建本地能力绑定。 */
      providerIds: nextProviders,
      /** 中文：只有 Preload 已注册的 Service 才能进入可选择列表。 */
      runtimeServiceKeys: runtimeSttServiceKeys,
      /** 中文：已有有效绑定保持不变，保证初始化幂等。 */
      existingBindings: capabilityBindingsById,
    })) {
      upsertCapabilityBinding(binding);
    }
    if (!isMacPlatform && sttProvider === 'macos') {
      clearCapabilitySelection();
    }
  }, [
    isMacPlatform,
    sttAvailableProviders,
    sttProvider,
    setAvailableProviders,
    clearCapabilitySelection,
    capabilityBindingsById,
    runtimeSttServiceKeys,
    upsertCapabilityBinding,
  ]);

  useEffect(() => {
    setSttValidationState(state => ({
      ...state,
      validation: buildValidationStateFromAvailableProviders(
        state,
        sttAvailableProviders
      ),
    }));
  }, [sttAvailableProviders, setSttValidationState]);
};
