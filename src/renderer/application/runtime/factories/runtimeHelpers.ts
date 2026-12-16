// Shared runtime helpers for renderer wiring.
import type { Logger } from 'lib/logger/Logger';
import { PreloadAuthFacade } from 'renderer/facade/domain/AuthFacade';
import { PreloadClientConfigFacade } from 'renderer/facade/preload/PreloadClientConfigFacade';
import { createPreloadInterviewFacade } from 'renderer/facade/preload/PreloadInterviewFacade';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type {
  SttCapabilityRequirement,
  SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';

import { getSelectedSttCapabilityRoute } from './sttCapabilityRoute';

export const getWindowLogger = (): Logger | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }
  return window.App?.logger;
};

export const getSelectedDeviceIdSnapshot = (): string | null =>
  useSettingsStore.getState().selectedAudioDeviceId;

export const getLocalAudioCaptureEnabledSnapshot = (): boolean =>
  useSettingsStore.getState().localAudioCaptureEnabled;

export const getLocalAudioDeviceIdSnapshot = (): string | null =>
  useSettingsStore.getState().localAudioDeviceId;

/** 中文：返回设置层已经解析好的 STT 路由，供 Facade 冻结本次选择。 */
export const getSelectedSttRouteSnapshot = (
  /** 中文：业务可选的 Service 执行形态要求；缺省时保持现有默认选择。 */
  requirement?: SttCapabilityRequirement
): SttCapabilityRoute | null => getSelectedSttCapabilityRoute(requirement);

export const createRuntimeInterviewFacade = () =>
  createPreloadInterviewFacade({
    getSelectedDeviceId: getSelectedDeviceIdSnapshot,
  });

export const createRuntimeAuthFacade = () => new PreloadAuthFacade();

export const createRuntimeClientConfigFacade = () =>
  new PreloadClientConfigFacade();
