/*
 * Computes STT controls display state for renderer UI.
 */
import {
  type SttServiceRouteReference,
  getSttServiceCapabilityForRoute,
} from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';

export interface UseSttControlsStateInput {
  sttProvider: SttProviderId | null;
  sttAvailableProviders: SttProviderId[];
  /** 中文：上层按实时业务意图解析并冻结的 Service 身份。 */
  sttCapabilityRoute?: SttServiceRouteReference | null;
  disabledHint: string;
}

export function useSttControlsState({
  sttProvider,
  sttAvailableProviders,
  sttCapabilityRoute,
  disabledHint,
}: UseSttControlsStateInput) {
  const sttControlEnabled =
    sttProvider !== null && sttAvailableProviders.includes(sttProvider);
  const sttControlHint = sttControlEnabled ? undefined : disabledHint;
  /** 中文：展示能力只来自 Route 冻结的 Service，不按 Provider 顺序猜测。 */
  const sttServiceCapability =
    getSttServiceCapabilityForRoute(sttCapabilityRoute);
  const isSentenceWindowMode =
    sttServiceCapability?.supportedModes.includes('sentence_window_commit') ??
    false;

  return {
    sttControlEnabled,
    sttControlHint,
    sttServiceCapability,
    isSentenceWindowMode,
  };
}
