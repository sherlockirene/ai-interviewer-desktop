// Preload bridge for lane-based authorization center operations.
import { ipcRenderer } from 'electron';

import {
  type AuthorizationAuthorizeInput,
  type AuthorizationCenterResult,
  type AuthorizationDetectInput,
  type AuthorizationLane,
  type AuthorizationProbeInput,
  createPermissionObservation,
} from 'shared/permissions/authorizationContract';
import { AUTHORIZATION_CENTER_IPC_CHANNELS } from 'shared/permissions/authorizationIpc';
import { preloadLogger } from '../logger';
import {
  type SourceCapabilityProbe,
  createSourceCapabilityProbe,
} from './sourceCapabilityProbe';

/** 中文：授权 API 的可替换来源能力探针，便于隔离系统采集和测试。 */
export type AuthorizationApiDependencies = {
  /** 中文：实际验证系统音频或屏幕来源的公共探针。 */
  sourceCapabilityProbe?: SourceCapabilityProbe;
};

const resolveObservationAction = (
  /** 中文：屏幕权限检测得到的原始系统状态。 */
  rawStatus: NonNullable<AuthorizationCenterResult['screenCapture']>['status'],
  /** 中文：实际来源探针是否成功。 */
  probeSucceeded: boolean
): 'none' | 'open_settings' | 'retry' => {
  if (probeSucceeded) {
    return 'none';
  }
  return rawStatus === 'granted' ? 'retry' : 'open_settings';
};

const mergeScreenCapabilityProbeResult = (
  /** 中文：权限中心返回的原始屏幕授权结果。 */
  detected: AuthorizationCenterResult,
  /** 中文：来源能力探针返回的实际验证结果。 */
  probeResult: Awaited<ReturnType<SourceCapabilityProbe['probe']>>
): AuthorizationCenterResult => {
  const rawStatus = detected.screenCapture?.status ?? 'unavailable';
  const probeSucceeded = probeResult.ok;
  const capabilityError =
    !probeSucceeded && probeResult.errorCode !== 'none'
      ? { capabilityErrorCode: probeResult.errorCode }
      : {};
  const effectiveStatus = probeSucceeded
    ? 'available'
    : rawStatus === 'granted'
      ? 'unavailable'
      : rawStatus === 'unavailable'
        ? 'unavailable'
        : 'needs_user_action';
  const observation = createPermissionObservation({
    /** 中文：系统音频与 OCR 共享同一屏幕采集权限标识。 */
    permissionId: 'screen',
    /** 中文：保留权限中心原始系统状态，不用探针结果覆盖它。 */
    rawStatus,
    /** 中文：由主动探针确认实际来源是否可用。 */
    effectiveStatus,
    /** 中文：当前观察结果由公共来源能力探针产生。 */
    evidence: 'active_probe',
    /** 中文：探针成功无需动作，失败按原始状态决定设置或重试。 */
    action: resolveObservationAction(rawStatus, probeSucceeded),
    /** 中文：使用探针完成时间，防止旧检测覆盖新状态。 */
    checkedAt: probeResult.checkedAt,
  });

  const screenCapture = detected.screenCapture
    ? {
        ...detected.screenCapture,
        observation,
        /** 中文：系统权限结论始终来自权限中心的原始状态。 */
        permissionGranted: rawStatus === 'granted',
        /** 中文：来源能力结论只来自本次主动探针。 */
        capabilityAvailable: probeSucceeded,
        /** 中文：标记本次探针实际验证的是哪一种来源。 */
        source: probeResult.source,
        /** 中文：透传探针失败分类，供 UI 区分超时和真实不可用。 */
        ...capabilityError,
        needsAttention: !probeSucceeded,
        /** 中文：外层动作必须与实际观察一致；已授权但探针失败只能重新检测。 */
        recommendedAction: resolveObservationAction(rawStatus, probeSucceeded),
        requiresManualSetup: !probeSucceeded,
      }
    : {
        observation,
        /** 中文：没有屏幕快照时仍保留原始权限层语义。 */
        permissionGranted: rawStatus === 'granted',
        /** 中文：探针结果是当前唯一的来源能力结论。 */
        capabilityAvailable: probeSucceeded,
        /** 中文：标记本次探针实际验证的来源。 */
        source: probeResult.source,
        /** 中文：缺少旧快照时也保留探针失败分类。 */
        ...capabilityError,
        status: rawStatus,
        needsAttention: !probeSucceeded,
        /** 中文：缺少旧快照时也必须按当前探针结果决定恢复动作。 */
        recommendedAction: resolveObservationAction(rawStatus, probeSucceeded),
        requiresManualSetup: !probeSucceeded,
      };

  return {
    ...detected,
    ok: probeSucceeded,
    resultCode: probeSucceeded ? 'ok' : 'needs_attention',
    /** 中文：只暴露当前状态真正支持的恢复动作，避免错误打开系统设置。 */
    recoveryActions: probeSucceeded
      ? ['none']
      : [resolveObservationAction(rawStatus, false)],
    screenCapture,
  };
};

/**
 * Creates authorization center API exposed to the renderer.
 */
export const createAuthorizationAPI = (
  /** 中文：授权 API 的系统来源探针依赖；缺省使用真实 Preload 采集实现。 */
  dependencies: AuthorizationApiDependencies = {}
) => {
  const sourceCapabilityProbe =
    dependencies.sourceCapabilityProbe ?? createSourceCapabilityProbe();
  /** 中文：同一来源的进行中探针；避免重复建立短生命周期采集资源。 */
  const probeInFlight = new Map<
    AuthorizationProbeInput['source'],
    Promise<AuthorizationCenterResult>
  >();
  const detect = (
    /** 中文：要读取的权限车道。 */
    input: AuthorizationDetectInput
  ): Promise<AuthorizationCenterResult> =>
    ipcRenderer.invoke(AUTHORIZATION_CENTER_IPC_CHANNELS.detect, input);
  const authorize = (
    /** 中文：要发起授权的权限车道。 */
    input: AuthorizationAuthorizeInput
  ): Promise<AuthorizationCenterResult> =>
    ipcRenderer.invoke(AUTHORIZATION_CENTER_IPC_CHANNELS.authorize, input);

  return {
    detect,
    authorize,
    /** 中文：先读取系统状态，再用短生命周期探针确认实际来源能力。 */
    probe: (
      /** 中文：当前来源需要验证的授权车道与来源类型。 */
      input: AuthorizationProbeInput
    ): Promise<AuthorizationCenterResult> => {
      const existing = probeInFlight.get(input.source);
      if (existing) {
        return existing;
      }

      const operation = (async (): Promise<AuthorizationCenterResult> => {
        const startedAt = Date.now();
        /** 中文：必须在 IPC 权限读取前启动真实来源探针，保留用户点击带来的授权上下文。 */
        const probePromise = sourceCapabilityProbe.probe({
          source: input.source,
        });
        const detected = await detect({ lane: input.lane });
        const probeResult = await probePromise;
        if (!probeResult.ok) {
          preloadLogger.warn('authorization.source_probe_failed', {
            /** 中文：本次探针所属的授权车道。 */
            lane: input.lane,
            /** 中文：本次实际验证的来源能力。 */
            source: input.source,
            /** 中文：稳定的底层探针失败分类。 */
            errorCode: probeResult.errorCode,
            /** 中文：底层采集 API 返回的诊断信息，不包含音频数据。 */
            errorMessage: probeResult.errorMessage,
            /** 中文：权限中心读取到的原始系统权限状态。 */
            rawPermissionStatus: detected.screenCapture?.status,
            /** 中文：本次探针完成时间，便于和启动日志关联。 */
            checkedAt: probeResult.checkedAt,
            /** 中文：记录探针从启动到完成/超时的实际耗时。 */
            elapsedMs: Date.now() - startedAt,
          });
        }
        return mergeScreenCapabilityProbeResult(detected, probeResult);
      })();
      probeInFlight.set(input.source, operation);
      return operation.finally(() => {
        if (probeInFlight.get(input.source) === operation) {
          probeInFlight.delete(input.source);
        }
      });
    },
    reset: (
      /** 中文：需要重置的授权车道，仅供开发诊断使用。 */
      lane: AuthorizationLane
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(AUTHORIZATION_CENTER_IPC_CHANNELS.reset, lane),
  };
};
