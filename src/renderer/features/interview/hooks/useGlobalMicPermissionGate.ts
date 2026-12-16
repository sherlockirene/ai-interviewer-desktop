// Handles global microphone permission detection and recovery actions.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { PermissionStatus } from 'shared/permissions/types';

type GlobalMicAutoDetectResult = {
  status: PermissionStatus;
  errorCode: string | null;
};

const isMacosPlatform = () => {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return navigator.platform.toLowerCase().includes('mac');
};

export interface GlobalMicPermissionGateState {
  micPermissionStatus: PermissionStatus;
  showMicPermissionWarning: boolean;
  micPermissionErrorCode: string | null;
  requestMicPermission: () => void;
}

/**
 * Global microphone gate used by StatusBar and interview entry points.
 */
export const useGlobalMicPermissionGate = (): GlobalMicPermissionGateState => {
  const [micPermissionStatus, setMicPermissionStatus] =
    useState<PermissionStatus>('unavailable');
  const [micPermissionErrorCode, setMicPermissionErrorCode] = useState<
    string | null
  >(null);
  const detectInFlightRef = useRef<Promise<GlobalMicAutoDetectResult> | null>(
    null
  );
  /** 中文：只允许最近一次检测或授权操作提交全局麦克风状态。 */
  const latestOperationRef = useRef(0);
  const isMacos = useMemo(() => isMacosPlatform(), []);

  const applyMicState = useCallback(
    (status: PermissionStatus, errorCode: string | null) => {
      setMicPermissionStatus(prev => (prev === status ? prev : status));
      setMicPermissionErrorCode(prev =>
        prev === errorCode ? prev : errorCode
      );
    },
    []
  );

  const beginOperation = useCallback(() => {
    latestOperationRef.current += 1;
    return latestOperationRef.current;
  }, []);

  const applyOperationState = useCallback(
    (
      /** 中文：产生本次状态的检测或授权操作编号。 */
      operationId: number,
      /** 中文：本次操作得到的系统麦克风状态。 */
      status: PermissionStatus,
      /** 中文：本次操作得到的统一错误码。 */
      errorCode: string | null
    ) => {
      if (operationId !== latestOperationRef.current) {
        return;
      }
      applyMicState(status, errorCode);
    },
    [applyMicState]
  );

  const syncMicPermissionStatus =
    useCallback(async (): Promise<GlobalMicAutoDetectResult> => {
      if (detectInFlightRef.current) {
        return detectInFlightRef.current;
      }

      const operationId = beginOperation();

      const authorizationApi = window.App?.authorization;
      if (!authorizationApi?.detect) {
        const unsupportedResult: GlobalMicAutoDetectResult = {
          status: 'unavailable',
          errorCode: 'unsupported_platform',
        };
        applyOperationState(
          operationId,
          unsupportedResult.status,
          unsupportedResult.errorCode
        );
        return unsupportedResult;
      }

      detectInFlightRef.current = (async () => {
        try {
          const result = await authorizationApi.detect({
            lane: 'global_mic',
          });
          const detectResult: GlobalMicAutoDetectResult = {
            status: result.globalMic?.status ?? 'unavailable',
            errorCode: result.resultCode ?? null,
          };
          applyOperationState(
            operationId,
            detectResult.status,
            detectResult.errorCode
          );
          return detectResult;
        } catch {
          const unknownResult: GlobalMicAutoDetectResult = {
            status: 'unavailable',
            errorCode: 'unknown',
          };
          applyOperationState(
            operationId,
            unknownResult.status,
            unknownResult.errorCode
          );
          return unknownResult;
        } finally {
          detectInFlightRef.current = null;
        }
      })();

      return detectInFlightRef.current;
    }, [applyOperationState, beginOperation]);

  const requestMicPermission = useCallback(() => {
    const operationId = beginOperation();
    const authorizationApi = window.App?.authorization;
    if (!authorizationApi?.authorize) {
      applyOperationState(operationId, 'unavailable', 'unsupported_platform');
      return;
    }

    void (async () => {
      try {
        const result = await authorizationApi.authorize({
          lane: 'global_mic',
        });
        applyOperationState(
          operationId,
          result.globalMic?.status ?? 'unavailable',
          result.resultCode ?? null
        );
      } catch {
        applyOperationState(operationId, 'unavailable', 'unknown');
        await syncMicPermissionStatus();
      }
    })();
  }, [applyOperationState, beginOperation, syncMicPermissionStatus]);

  useEffect(() => {
    void syncMicPermissionStatus();
  }, [syncMicPermissionStatus]);

  return {
    micPermissionStatus,
    showMicPermissionWarning: isMacos && micPermissionStatus !== 'granted',
    micPermissionErrorCode,
    requestMicPermission,
  };
};
