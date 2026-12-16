// Dev-only page to manually verify macOS Speech STT bridge events.
import { useEffect, useMemo, useState } from 'react';

import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttListenConfig } from 'shared/stt/types';

const TEXT = {
  title: 'Speech STT Smoke Test',
  description:
    'Manual validation for macOS Speech STT bridge. Requires permissions.',
  start: 'Start',
  stop: 'Stop',
  languageLabel: 'Language (optional)',
  deviceLabel: 'Device ID (optional)',
  systemDefault: 'System Default',
  debugLabel: 'Debug',
  providerLabel: 'STT Provider',
  deviceUidLabel: 'Active Device UID',
  languagePlaceholder: 'zh-CN',
  emptyValue: '-',
  deviceSelectPlaceholder: 'Select device',
  refreshDevices: 'Refresh',
  status: {
    idle: 'Idle',
    listening: 'Listening',
    error: 'Error',
  },
  partialLabel: 'Partial',
  finalLabel: 'Final',
  errorLabel: 'Error',
};

type SmokeStatus = 'idle' | 'listening' | 'error';

type SttBridgeApi = {
  startListeningWithRoute?: (input: {
    /** 中文：开发 Smoke 固定验证 macOS local 路由，不读取设置 Store。 */
    route: SttCapabilityRoute;
    /** 中文：本次 Smoke 的语言和设备参数。 */
    config?: SttListenConfig;
  }) => Promise<void>;
  /** 中文：停止可能返回公共音频证据片段；Smoke 页面只关心完成或失败。 */
  stopListening?: () => Promise<unknown>;
  listInputDevices?: (
    /** 中文：Smoke 当前验证的冻结本地 STT 路由。 */
    route: SttCapabilityRoute
  ) => Promise<{ deviceId: string; label: string }[]>;
  onPartial?: (listener: (text: string) => void) => () => void;
  onFinal?: (listener: (text: string) => void) => () => void;
  onError?: (listener: (error: { code: string }) => void) => () => void;
};

type AudioDeviceApi = {
  listInputDevices?: () => Promise<{ deviceId: string; label: string }[]>;
};

const { App } = window;
const SYSTEM_DEVICE_ID = 'system';
const MACOS_LOCAL_ROUTE: SttCapabilityRoute = Object.freeze({
  /** 中文：开发 Smoke 路由属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：开发 Smoke 只验证 macOS 原生能力。 */
  providerId: 'macos',
  /** 中文：开发 Smoke 使用 macOS 原生 STT 服务。 */
  serviceId: 'macos-native',
  /** 中文：macOS 服务采用本地会话执行形态。 */
  executionKind: 'local_session',
  /** 中文：开发烟囱页实时采集使用设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：macOS 原生能力不进入云端计费。 */
  source: 'local',
  /** 中文：开发 Smoke 使用连续音频调度模式。 */
  mode: 'continuous_stream',
  /** 中文：macOS 原生能力没有模型。 */
  model: null,
  /** 中文：开发 Smoke 的稳定选择身份。 */
  selectionKey: 'stt:macos:local:',
  /** 中文：开发 Smoke 不模拟设置阶段自动降级。 */
  fallbackReason: null,
});

export function SttSpeechSmokePage() {
  const sttApi = (App?.stt ?? {}) as SttBridgeApi;
  const deviceApi = (App?.audioDevices ?? {}) as AudioDeviceApi;
  const [status, setStatus] = useState<SmokeStatus>('idle');
  const [language, setLanguage] = useState('');
  const [deviceId, setDeviceId] = useState(SYSTEM_DEVICE_ID);
  const [devices, setDevices] = useState<{ deviceId: string; label: string }[]>(
    []
  );
  const [partialText, setPartialText] = useState('');
  const [finalText, setFinalText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const providerName = MACOS_LOCAL_ROUTE.providerId;

  const formatError = (value: unknown) => {
    if (value instanceof Error) {
      return value.message || value.name;
    }
    if (value && typeof value === 'object') {
      if ('code' in value && typeof value.code === 'string') {
        return value.code;
      }
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
    return String(value);
  };

  const isReady = useMemo(
    () => Boolean(sttApi.startListeningWithRoute && sttApi.stopListening),
    [sttApi]
  );

  const loadDevices = () => {
    const listSttDevices = sttApi.listInputDevices;
    const listAudioDevices = deviceApi.listInputDevices;
    if (!listSttDevices && !listAudioDevices) {
      return;
    }
    const load = async () => {
      if (listSttDevices) {
        try {
          const items = await listSttDevices(MACOS_LOCAL_ROUTE);
          if (items.length > 0) {
            setDevices(items);
            return;
          }
        } catch {
          // Fall back to browser enumeration when STT list fails.
        }
      }

      if (!listAudioDevices) {
        setDevices([]);
        return;
      }
      try {
        const items = await listAudioDevices();
        setDevices(items);
      } catch {
        setDevices([]);
      }
    };

    void load();
  };

  useEffect(() => {
    loadDevices();
  }, []);

  useEffect(() => {
    const stopPartial = sttApi.onPartial?.(text => {
      setPartialText(text);
    });
    const stopFinal = sttApi.onFinal?.(text => {
      setFinalText(text);
    });
    const stopError = sttApi.onError?.(payload => {
      setError(formatError(payload));
      setStatus('error');
    });

    return () => {
      stopPartial?.();
      stopFinal?.();
      stopError?.();
    };
  }, [sttApi]);

  const handleStart = async () => {
    if (!sttApi.startListeningWithRoute) {
      return;
    }
    setError(null);
    setStatus('listening');
    setPartialText('');
    setFinalText('');

    const config: SttListenConfig = {};
    if (language) {
      config.language = language;
    }
    if (deviceId && deviceId !== SYSTEM_DEVICE_ID) {
      config.deviceId = deviceId;
    }

    try {
      await sttApi.startListeningWithRoute({
        route: MACOS_LOCAL_ROUTE,
        config,
      });
    } catch (err) {
      setStatus('error');
      setError(formatError(err));
    }
  };

  const handleStop = async () => {
    if (!sttApi.stopListening) {
      return;
    }
    setError(null);
    try {
      await sttApi.stopListening();
      setStatus('idle');
    } catch (err) {
      setStatus('error');
      setError(formatError(err));
    }
  };

  return (
    <div className="p-6 text-sm">
      <h1 className="text-base font-semibold">{TEXT.title}</h1>
      <p className="mt-2 text-xs text-[var(--ui-text-subtle)]">
        {TEXT.description}
      </p>

      <div className="mt-4 grid gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--ui-text-subtle)]">
            {TEXT.languageLabel}
          </span>
          <input
            className="rounded border px-2 py-1"
            value={language}
            onChange={event => setLanguage(event.target.value)}
            placeholder={TEXT.languagePlaceholder}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--ui-text-subtle)]">
            {TEXT.deviceLabel}
          </span>
          <div className="flex gap-2">
            <select
              className="min-w-60 rounded border px-2 py-1"
              value={deviceId}
              onChange={event => setDeviceId(event.target.value)}
            >
              <option value={SYSTEM_DEVICE_ID}>{TEXT.systemDefault}</option>
              {devices.length ? null : (
                <option value="">{TEXT.deviceSelectPlaceholder}</option>
              )}
              {devices.map(device => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label}
                </option>
              ))}
            </select>
            <button
              className="rounded border px-3 py-1 disabled:opacity-50"
              type="button"
              onClick={loadDevices}
              disabled={!sttApi.listInputDevices && !deviceApi.listInputDevices}
            >
              {TEXT.refreshDevices}
            </button>
          </div>
        </label>

        <div className="flex items-center gap-2">
          <button
            className="rounded border px-3 py-1 disabled:opacity-50"
            onClick={handleStart}
            type="button"
            disabled={!isReady || status === 'listening'}
          >
            {TEXT.start}
          </button>
          <button
            className="rounded border px-3 py-1 disabled:opacity-50"
            onClick={handleStop}
            type="button"
            disabled={!isReady || status !== 'listening'}
          >
            {TEXT.stop}
          </button>
          <span className="text-xs text-[var(--ui-text-subtle)]">
            {TEXT.status[status]}
          </span>
        </div>

        <div className="rounded border px-3 py-2">
          <p className="text-xs text-[var(--ui-text-subtle)]">
            {TEXT.partialLabel}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm">
            {partialText || TEXT.emptyValue}
          </p>
        </div>

        <div className="rounded border px-3 py-2">
          <p className="text-xs text-[var(--ui-text-subtle)]">
            {TEXT.finalLabel}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm">
            {finalText || TEXT.emptyValue}
          </p>
        </div>

        <div className="rounded border px-3 py-2">
          <p className="text-xs text-[var(--ui-text-subtle)]">
            {TEXT.debugLabel}
          </p>
          <div className="mt-1 grid gap-1 text-sm">
            <span>
              {TEXT.providerLabel}: {providerName || TEXT.emptyValue}
            </span>
            <span>
              {TEXT.deviceUidLabel}:{' '}
              {deviceId === SYSTEM_DEVICE_ID
                ? TEXT.systemDefault
                : deviceId || TEXT.emptyValue}
            </span>
          </div>
        </div>

        <div className="rounded border px-3 py-2">
          <p className="text-xs text-[var(--ui-text-subtle)]">
            {TEXT.errorLabel}
          </p>
          <p className="mt-1 text-sm text-[var(--ui-status-error)]">
            {error ?? TEXT.emptyValue}
          </p>
        </div>
      </div>
    </div>
  );
}
