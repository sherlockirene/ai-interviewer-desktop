// Handles speech permission flows for provider-level macOS STT interactions.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { MacosSttAuthorizationStatus } from 'shared/stt/types';

type SpeechAutoDetectResult = {
  /** 中文：macOS Speech 当前真实授权状态。 */
  speechStatus: MacosSttAuthorizationStatus['speech'] | null;
  /** 中文：本次权限查询对应的统一结果码。 */
  errorCode: string | null;
};

let speechAutoDetectInFlight: Promise<SpeechAutoDetectResult> | null = null;

const isMacosPlatform = () => {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return navigator.platform.toLowerCase().includes('mac');
};

export interface ProviderSpeechPermissionGateState {
  macosAuthStatus: MacosSttAuthorizationStatus | null;
  speechPermissionErrorCode: string | null;
  refreshSpeechAuthStatus: () => Promise<void>;
  requestSpeechAuthorization: () => Promise<void>;
}

/**
 * Provider-level speech permission gate for `macos` STT provider.
 */
export const useProviderSpeechPermissionGate =
  (): ProviderSpeechPermissionGateState => {
    const [macosAuthStatus, setMacosAuthStatus] =
      useState<MacosSttAuthorizationStatus | null>(null);
    const [speechPermissionErrorCode, setSpeechPermissionErrorCode] = useState<
      string | null
    >(null);
    const refreshInFlightRef = useRef<Promise<void> | null>(null);
    /** 中文：只允许最近一次检测/授权操作提交状态，阻断过期结果回写。 */
    const latestOperationRef = useRef(0);
    const isMacos = useMemo(() => isMacosPlatform(), []);

    const applySpeechState = useCallback(
      (
        speechStatus: MacosSttAuthorizationStatus['speech'] | null,
        errorCode: string | null
      ) => {
        if (speechStatus === null) {
          setMacosAuthStatus(prev => (prev === null ? prev : null));
        } else {
          setMacosAuthStatus(prev => {
            const next: MacosSttAuthorizationStatus = {
              microphone: 'unknown',
              speech: speechStatus,
              micGranted: false,
              speechGranted: speechStatus === 'authorized',
            };
            if (
              prev &&
              prev.microphone === next.microphone &&
              prev.speech === next.speech &&
              prev.micGranted === next.micGranted &&
              prev.speechGranted === next.speechGranted
            ) {
              return prev;
            }
            return next;
          });
        }

        setSpeechPermissionErrorCode(prev =>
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
        operationId: number,
        speechStatus: MacosSttAuthorizationStatus['speech'] | null,
        errorCode: string | null
      ) => {
        if (operationId !== latestOperationRef.current) {
          return;
        }
        applySpeechState(speechStatus, errorCode);
      },
      [applySpeechState]
    );

    const refreshSpeechAuthStatus = useCallback(async () => {
      if (refreshInFlightRef.current) {
        return refreshInFlightRef.current;
      }

      const operationId = beginOperation();

      refreshInFlightRef.current = (async () => {
        const authorizationApi = window.App?.authorization;
        if (!isMacos || !authorizationApi?.detect) {
          applyOperationState(operationId, null, 'unsupported_platform');
          return;
        }
        try {
          const result = await authorizationApi.detect({
            lane: 'provider_speech',
          });
          const speechStatus = result.providerSpeech?.speechStatus ?? 'unknown';
          applyOperationState(
            operationId,
            speechStatus,
            result.resultCode ?? null
          );
        } catch {
          applyOperationState(operationId, null, 'unknown');
        } finally {
          refreshInFlightRef.current = null;
        }
      })();

      return refreshInFlightRef.current;
    }, [applyOperationState, beginOperation, isMacos]);

    const requestSpeechAuthorization = useCallback(async () => {
      const operationId = beginOperation();
      if (!isMacos) {
        return;
      }
      const authorizationApi = window.App?.authorization;
      if (!authorizationApi?.authorize) {
        applyOperationState(operationId, null, 'unsupported_platform');
        return;
      }

      try {
        const result = await authorizationApi.authorize({
          lane: 'provider_speech',
        });
        const speechStatus = result.providerSpeech?.speechStatus ?? 'unknown';
        applyOperationState(
          operationId,
          speechStatus,
          result.resultCode ?? null
        );
        return;
      } catch {
        await refreshSpeechAuthStatus();
        return;
      }
    }, [applyOperationState, beginOperation, isMacos, refreshSpeechAuthStatus]);

    const syncSpeechAuthStatusOnStartupOnce = useCallback(async () => {
      const operationId = beginOperation();
      if (speechAutoDetectInFlight) {
        const result = await speechAutoDetectInFlight;
        applyOperationState(operationId, result.speechStatus, result.errorCode);
        return;
      }
      speechAutoDetectInFlight = (async () => {
        const authorizationApi = window.App?.authorization;
        if (!isMacos || !authorizationApi?.detect) {
          return {
            speechStatus: null,
            errorCode: 'unsupported_platform',
          };
        }
        try {
          const result = await authorizationApi.detect({
            lane: 'provider_speech',
          });
          return {
            speechStatus: result.providerSpeech?.speechStatus ?? 'unknown',
            errorCode: result.resultCode ?? null,
          };
        } catch {
          return {
            speechStatus: null,
            errorCode: 'unknown',
          };
        }
      })();
      try {
        const result = await speechAutoDetectInFlight;
        applyOperationState(operationId, result.speechStatus, result.errorCode);
      } finally {
        speechAutoDetectInFlight = null;
      }
    }, [applyOperationState, beginOperation, isMacos]);

    useEffect(() => {
      void syncSpeechAuthStatusOnStartupOnce();
    }, [syncSpeechAuthStatusOnStartupOnce]);

    return {
      macosAuthStatus,
      speechPermissionErrorCode,
      refreshSpeechAuthStatus,
      requestSpeechAuthorization,
    };
  };
