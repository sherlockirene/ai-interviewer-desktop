import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type {
  AuthorizationAuthorizeInput,
  AuthorizationCenterResult,
  AuthorizationDetectInput,
  AuthorizationProbeInput,
} from 'shared/permissions/authorizationContract';
import type { SttAudioSourceKind } from 'shared/stt/types';
import {
  type SttSourcePermissionState,
  createCheckingSttSourcePermissionState,
  createIdleSttSourcePermissionState,
  mapAuthorizationResultToSttSourcePermissionState,
} from '../model/sttSourcePermissionModel';

/** 中文：主页面来源控件能使用的最小公共授权 API，不暴露 Electron 实现。 */
export type SttSourceAuthorizationApi = {
  /** 中文：读取一个全局授权车道的原始状态。 */
  detect: (
    /** 中文：本次读取的授权车道。 */
    input: AuthorizationDetectInput
  ) => Promise<AuthorizationCenterResult>;
  /** 中文：请求一个全局授权车道的系统授权动作。 */
  authorize: (
    /** 中文：本次授权的目标车道。 */
    input: AuthorizationAuthorizeInput
  ) => Promise<AuthorizationCenterResult>;
  /** 中文：验证系统音频实际采集能力；仅由明确用户操作或真实启动流程触发。 */
  probe?: (
    /** 中文：本次主动验证的屏幕来源。 */
    input: AuthorizationProbeInput
  ) => Promise<AuthorizationCenterResult>;
};

/** 中文：主页面两个来源槽位的授权状态 Hook 输入。 */
export type UseSttSourcePermissionStateInput = {
  /** 中文：公共授权中心 API；没有 API 时返回不可用状态而不抛出渲染异常。 */
  authorization?: SttSourceAuthorizationApi | null;
  /** 中文：Quick Control 当前选择的对方音频来源。 */
  otherSourceKind: SttAudioSourceKind;
  /** 中文：Pending 当前选择的己方来源；未启用或未选设备时为空。 */
  selfSourceKind: SttAudioSourceKind | null;
};

/** 中文：Hook 对外暴露的两个来源状态和授权操作。 */
export type UseSttSourcePermissionStateResult = {
  /** 中文：对方来源槽位状态，只由对方来源选择决定。 */
  other: SttSourcePermissionState;
  /** 中文：己方来源槽位状态，只由己方来源选择决定。 */
  self: SttSourcePermissionState;
  /** 中文：重新检查两个当前来源，不改变来源选择。 */
  refresh: () => Promise<void>;
  /** 中文：请求指定来源槽位所需权限，完成后重新检测真实状态。 */
  requestPermission: (routeId: 'self' | 'other') => Promise<void>;
  /** 中文：真实 STT 已成功启动后，把当前来源能力同步为可用。 */
  confirmSourceAvailable: (routeId: 'self' | 'other') => void;
};

type SourceSlot = {
  /** 中文：来源状态要交付到的主页面槽位。 */
  routeId: 'self' | 'other';
  /** 中文：该槽位当前冻结的中性音频来源。 */
  sourceKind: SttAudioSourceKind | null;
  /** 中文：没有来源选择时不发起权限检测。 */
  active: boolean;
};

/** 中文：控制来源状态读取是否允许建立一次实际采集能力探针。 */
type SourcePermissionReadOptions = {
  /** 中文：仅在用户明确操作或来源切换时允许验证实际系统音频能力。 */
  useActiveProbe?: boolean;
};

/** 中文：按来源槽位保存已通过主动探针的状态，切换来源后可安全恢复。 */
type VerifiedSourceStateCache = Map<string, SttSourcePermissionState>;

/** 中文：缓存键同时包含 UI 槽位和来源，避免不同来源或槽位串用状态。 */
const getVerifiedSourceCacheKey = (
  /** 中文：来源状态所属的主页面槽位。 */
  routeId: 'self' | 'other',
  /** 中文：被主动探针验证的中性来源。 */
  sourceKind: SttAudioSourceKind
): string => `${routeId}:${sourceKind}`;

const sharedOperationInFlight = new Map<
  string,
  Promise<AuthorizationCenterResult>
>();

/** 中文：相同系统权限的并发检测/授权只保留一个底层调用。 */
const runSharedOperation = (
  /** 中文：全局权限操作键；不包含业务任务或 UI 组件名。 */
  key: string,
  /** 中文：实际调用公共授权 API 的操作。 */
  operation: () => Promise<AuthorizationCenterResult>
): Promise<AuthorizationCenterResult> => {
  const existing = sharedOperationInFlight.get(key);
  if (existing) {
    return existing;
  }
  const current = operation();
  sharedOperationInFlight.set(key, current);
  return current.finally(() => {
    if (sharedOperationInFlight.get(key) === current) {
      sharedOperationInFlight.delete(key);
    }
  });
};

/** 中文：按来源决定公共授权车道和去重键。 */
const getSourceOperationKey = (
  /** 中文：当前来源类型。 */
  sourceKind: SttAudioSourceKind
): 'global_mic' | 'screen_capture:system_audio' | 'none' => {
  if (sourceKind === 'system_audio') {
    return 'screen_capture:system_audio';
  }
  if (sourceKind === 'microphone' || sourceKind === 'audio_device') {
    return 'global_mic';
  }
  return 'none';
};

/** 中文：授权 API 不存在时的保守来源状态，避免页面把来源当成可用。 */
const createUnavailableState = (
  /** 中文：要显示错误的来源槽位。 */
  routeId: 'self' | 'other',
  /** 中文：当前来源类型。 */
  sourceKind: SttAudioSourceKind
): SttSourcePermissionState => ({
  routeId,
  sourceKind,
  active: true,
  status: 'unavailable',
  rawStatus: null,
  evidence: null,
  action: 'switch_source',
  resultCode: 'unknown',
  checkedAt: null,
});

/** 中文：不需要操作系统权限的保存音频来源直接视为可用。 */
const createRecordingState = (
  /** 中文：要显示状态的来源槽位。 */
  routeId: 'self' | 'other'
): SttSourcePermissionState => ({
  routeId,
  sourceKind: 'recording',
  active: true,
  status: 'available',
  rawStatus: null,
  evidence: 'system_status',
  action: 'none',
  resultCode: null,
  checkedAt: null,
});

/** 中文：被动刷新不能把已由真实 STT 验证的来源降级成待验证。 */
const preserveVerifiedSourceAfterPassiveRefresh = (
  /** 中文：刷新前已经保存的来源状态。 */
  previousState: SttSourcePermissionState | undefined,
  /** 中文：本次被动读取映射出的新状态。 */
  nextState: SttSourcePermissionState,
  /** 中文：本次读取是否明确禁止主动探针。 */
  options: SourcePermissionReadOptions
): SttSourcePermissionState => {
  if (
    options.useActiveProbe !== false ||
    previousState?.sourceKind !== 'system_audio' ||
    previousState.status !== 'available' ||
    previousState.evidence !== 'active_probe' ||
    nextState.status !== 'needs_verification' ||
    nextState.rawStatus !== 'granted'
  ) {
    return nextState;
  }
  return {
    ...previousState,
    rawStatus: nextState.rawStatus,
    resultCode: nextState.resultCode,
  };
};

/** 中文：读取一个来源槽位的公共授权结果。 */
const readSourcePermission = async (
  /** 中文：当前来源槽位和中性来源。 */
  slot: SourceSlot,
  /** 中文：公共授权中心 API。 */
  authorization: SttSourceAuthorizationApi,
  /** 中文：本次读取是否允许执行实际来源能力探针。 */
  options: SourcePermissionReadOptions = {}
): Promise<SttSourcePermissionState> => {
  const sourceKind = slot.sourceKind;
  if (!sourceKind) {
    return createIdleSttSourcePermissionState(slot.routeId);
  }
  if (sourceKind === 'recording') {
    return createRecordingState(slot.routeId);
  }

  const operationKey = getSourceOperationKey(sourceKind);
  if (operationKey === 'none') {
    return createUnavailableState(slot.routeId, sourceKind);
  }

  const probe = authorization.probe;
  if (
    sourceKind === 'system_audio' &&
    probe &&
    options.useActiveProbe !== false
  ) {
    const result = await runSharedOperation(operationKey, () =>
      probe({
        lane: 'screen_capture',
        source: 'system_audio',
      })
    );
    return mapAuthorizationResultToSttSourcePermissionState({
      routeId: slot.routeId,
      sourceKind,
      result,
    });
  }

  const lane = sourceKind === 'system_audio' ? 'screen_capture' : 'global_mic';
  const result = await runSharedOperation(operationKey, () =>
    authorization.detect({ lane })
  );
  return mapAuthorizationResultToSttSourcePermissionState({
    routeId: slot.routeId,
    sourceKind,
    result,
  });
};

export const useSttSourcePermissionState = ({
  authorization,
  otherSourceKind,
  selfSourceKind,
}: UseSttSourcePermissionStateInput): UseSttSourcePermissionStateResult => {
  const slots = useMemo(
    () => ({
      other: {
        routeId: 'other' as const,
        sourceKind: otherSourceKind,
        active: true,
      },
      self: {
        routeId: 'self' as const,
        sourceKind: selfSourceKind,
        active: selfSourceKind !== null,
      },
    }),
    [otherSourceKind, selfSourceKind]
  );
  const [states, setStates] = useState(() => ({
    other: otherSourceKind
      ? createCheckingSttSourcePermissionState('other', otherSourceKind)
      : createIdleSttSourcePermissionState('other'),
    self: selfSourceKind
      ? createCheckingSttSourcePermissionState('self', selfSourceKind)
      : createIdleSttSourcePermissionState('self'),
  }));
  const versionsRef = useRef({ other: 0, self: 0 });
  /** 中文：保存最新授权 API，但不让不稳定的对象身份触发无限检测循环。 */
  const authorizationRef = useRef(authorization);
  authorizationRef.current = authorization;
  /** 中文：保存最新来源状态，授权按钮回调不因状态刷新而重建。 */
  const statesRef = useRef(states);
  statesRef.current = states;
  /** 中文：只缓存 active_probe 证据，不缓存普通系统权限读取结果。 */
  const verifiedSourceStateCacheRef = useRef<VerifiedSourceStateCache>(
    new Map()
  );
  const authorizationAvailable = Boolean(authorization);

  const updateSlot = useCallback(
    async (
      /** 中文：本次需要更新的来源槽位。 */
      slot: SourceSlot,
      /** 中文：本次更新是否允许打开实际来源探针。 */
      options: SourcePermissionReadOptions = {}
    ): Promise<void> => {
      const version = ++versionsRef.current[slot.routeId];
      const sourceKind = slot.sourceKind;
      const previousState = statesRef.current[slot.routeId];
      if (!slot.active || !sourceKind) {
        setStates(previous => {
          if (versionsRef.current[slot.routeId] !== version) {
            return previous;
          }
          return {
            ...previous,
            [slot.routeId]: createIdleSttSourcePermissionState(slot.routeId),
          };
        });
        return;
      }

      setStates(previous => {
        if (versionsRef.current[slot.routeId] !== version) {
          return previous;
        }
        return {
          ...previous,
          [slot.routeId]: createCheckingSttSourcePermissionState(
            slot.routeId,
            sourceKind
          ),
        };
      });

      let nextState: SttSourcePermissionState;
      try {
        const currentAuthorization = authorizationRef.current;
        nextState = currentAuthorization
          ? await readSourcePermission(slot, currentAuthorization, options)
          : createUnavailableState(slot.routeId, sourceKind);
      } catch {
        nextState = createUnavailableState(slot.routeId, sourceKind);
      }

      const cachedVerifiedState = verifiedSourceStateCacheRef.current.get(
        getVerifiedSourceCacheKey(slot.routeId, sourceKind)
      );

      setStates(previous => {
        if (versionsRef.current[slot.routeId] !== version) {
          return previous;
        }
        const deliveredState = preserveVerifiedSourceAfterPassiveRefresh(
          cachedVerifiedState ?? previousState,
          nextState,
          options
        );
        if (
          deliveredState.status === 'available' &&
          deliveredState.evidence === 'active_probe'
        ) {
          verifiedSourceStateCacheRef.current.set(
            getVerifiedSourceCacheKey(slot.routeId, sourceKind),
            deliveredState
          );
        }
        return {
          ...previous,
          [slot.routeId]: deliveredState,
        };
      });
    },
    []
  );

  const refresh = useCallback(async (): Promise<void> => {
    await Promise.all([
      updateSlot(slots.other, { useActiveProbe: false }),
      updateSlot(slots.self, { useActiveProbe: false }),
    ]);
  }, [slots, updateSlot]);

  const refreshOnWindowFocus = useCallback(async (): Promise<void> => {
    await Promise.all([
      updateSlot(slots.other, { useActiveProbe: false }),
      updateSlot(slots.self, { useActiveProbe: false }),
    ]);
  }, [slots, updateSlot]);

  useEffect(() => {
    void refresh();
  }, [refresh, authorizationAvailable]);

  useEffect(() => {
    const handleWindowFocus = (): void => {
      void refreshOnWindowFocus();
    };
    window.addEventListener('focus', handleWindowFocus);
    return () => window.removeEventListener('focus', handleWindowFocus);
  }, [refreshOnWindowFocus]);

  const requestPermission = useCallback(
    async (routeId: 'self' | 'other'): Promise<void> => {
      const slot = slots[routeId];
      const currentAuthorization = authorizationRef.current;
      const sourceKind = slot.sourceKind;
      if (!slot.active || !sourceKind || !currentAuthorization) {
        return;
      }

      const currentState = statesRef.current[routeId];
      if (
        currentState.action === 'none' ||
        currentState.action === 'switch_source'
      ) {
        return;
      }

      const version = ++versionsRef.current[routeId];
      setStates(previous => ({
        ...previous,
        [routeId]: createCheckingSttSourcePermissionState(routeId, sourceKind),
      }));

      try {
        if (currentState.action !== 'retry') {
          const lane =
            sourceKind === 'system_audio' ? 'screen_capture' : 'global_mic';
          await runSharedOperation(`authorize:${lane}`, () =>
            currentAuthorization.authorize({ lane })
          );
        }
        // 中文：授权弹窗/系统设置会消耗用户手势；只有用户明确点击“重新检测”时才启动主动探针。
        const useActiveProbe = currentState.action === 'retry';
        const nextState = await readSourcePermission(
          slot,
          currentAuthorization,
          { useActiveProbe }
        );
        if (
          nextState.status === 'available' &&
          nextState.evidence === 'active_probe'
        ) {
          verifiedSourceStateCacheRef.current.set(
            getVerifiedSourceCacheKey(routeId, sourceKind),
            nextState
          );
        }
        setStates(previous =>
          versionsRef.current[routeId] === version
            ? { ...previous, [routeId]: nextState }
            : previous
        );
      } catch {
        setStates(previous =>
          versionsRef.current[routeId] === version
            ? {
                ...previous,
                [routeId]: createUnavailableState(routeId, sourceKind),
              }
            : previous
        );
      }
    },
    [slots]
  );

  const confirmSourceAvailable = useCallback(
    (
      /** 中文：真实 STT 启动成功后需要确认的来源槽位。 */
      routeId: 'self' | 'other'
    ): void => {
      const slot = slots[routeId];
      const sourceKind = slot.sourceKind;
      if (!slot.active || !sourceKind) {
        return;
      }
      const version = ++versionsRef.current[routeId];
      setStates(previous => {
        const current = previous[routeId];
        if (
          versionsRef.current[routeId] !== version ||
          !current.active ||
          current.sourceKind !== sourceKind
        ) {
          return previous;
        }
        const nextState = {
          ...current,
          status: 'available' as const,
          rawStatus: current.rawStatus ?? ('granted' as const),
          evidence: 'active_probe' as const,
          action: 'none' as const,
          checkedAt: Date.now(),
        };
        verifiedSourceStateCacheRef.current.set(
          getVerifiedSourceCacheKey(routeId, sourceKind),
          nextState
        );
        return {
          ...previous,
          [routeId]: nextState,
        };
      });
    },
    [slots]
  );

  return {
    other: states.other,
    self: states.self,
    refresh,
    requestPermission,
    confirmSourceAvailable,
  };
};
