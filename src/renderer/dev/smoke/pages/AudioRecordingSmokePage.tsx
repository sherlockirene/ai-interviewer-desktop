// Dev-only page to manually verify system audio recording and WAV output.
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { AudioInputDevice } from 'shared/audio/types';

type RecordingStatus = 'idle' | 'recording' | 'stopping' | 'saved' | 'error';

type DevApi = {
  getDefaultRecordingPath?: () => string;
  openPath?: (targetPath: string) => Promise<string>;
};

type AudioDeviceApi = {
  listInputDevices: () => Promise<AudioInputDevice[]>;
};

type AudioRecordingApi = {
  start: (options: {
    path?: string;
    captureConfig?: { mode?: 'system' | 'device'; deviceId?: string };
  }) => Promise<undefined | { path?: string }>;
  stop: () => Promise<undefined | { captured?: boolean }>;
};

const { App } = window;

export function AudioRecordingSmokePage() {
  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [path, setPath] = useState('');
  const [mode, setMode] = useState<'system' | 'device'>('system');
  const [deviceId, setDeviceId] = useState('');
  const [devices, setDevices] = useState<AudioInputDevice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lastSavedPath, setLastSavedPath] = useState<string | null>(null);

  const devApi = (App?.dev ?? {}) as DevApi;
  const deviceApi = App?.audioDevices as AudioDeviceApi | undefined;
  const recordingApi = App?.audioRecording as AudioRecordingApi | undefined;

  const isReady = useMemo(
    () => Boolean(recordingApi?.start && recordingApi?.stop),
    [recordingApi]
  );

  useEffect(() => {
    const defaultPath = devApi.getDefaultRecordingPath?.();
    if (defaultPath) {
      setPath(defaultPath);
    }
  }, [devApi]);

  const loadDevices = useCallback(async () => {
    if (!deviceApi?.listInputDevices) {
      return;
    }
    setError(null);
    try {
      const inputs = await deviceApi.listInputDevices();
      setDevices(inputs);
      if (inputs.length && !deviceId) {
        setDeviceId(inputs[0].deviceId);
      }
    } catch (err) {
      setError(formatError(err));
    }
  }, [deviceApi, deviceId]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const formatError = (err: unknown) => {
    if (err instanceof Error) {
      return err.message || err.name;
    }
    if (err && typeof err === 'object') {
      const name =
        'name' in err && typeof err.name === 'string' ? err.name : '';
      const message =
        'message' in err && typeof err.message === 'string' ? err.message : '';
      if (name || message) {
        return [name, message].filter(Boolean).join(': ');
      }
    }
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  };

  const handleStart = async () => {
    if (!recordingApi) return;
    setError(null);
    setStatus('recording');
    setLastSavedPath(null);
    try {
      const result = await recordingApi.start({
        path,
        captureConfig:
          mode === 'device' || deviceId
            ? { mode, deviceId: deviceId || undefined }
            : { mode },
      });
      if (result?.path) {
        setPath(result.path);
      }
    } catch (err) {
      setStatus('error');
      setError(formatError(err));
    }
  };

  const handleStop = async () => {
    if (!recordingApi) return;
    setError(null);
    setStatus('stopping');
    try {
      await recordingApi.stop();
      setStatus('saved');
      setLastSavedPath(path);
    } catch (err) {
      setStatus('error');
      setError(formatError(err));
    }
  };

  const handleOpen = async () => {
    if (!lastSavedPath || !devApi.openPath) return;
    setError(null);
    const result = await devApi.openPath(lastSavedPath);
    if (result) {
      setError(result);
    }
  };

  return (
    <div className="p-6 text-sm">
      <h1 className="text-base font-semibold">Audio Recording Smoke Test</h1>
      <p className="mt-2 text-xs text-[var(--ui-text-subtle)]">
        Dev-only page for manual recording validation. Ensure the output
        directory exists.
      </p>

      <div className="mt-4 space-y-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--ui-text-subtle)]">
            Output WAV path
          </span>
          <input
            className="rounded border px-2 py-1"
            value={path}
            onChange={event => setPath(event.target.value)}
            placeholder="/path/to/output.wav"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--ui-text-subtle)]">
            Capture mode
          </span>
          <select
            className="rounded border px-2 py-1"
            value={mode}
            onChange={event =>
              setMode(event.target.value as 'system' | 'device')
            }
          >
            <option value="system">system</option>
            <option value="device">device</option>
          </select>
        </label>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-[var(--ui-text-subtle)]">Device</span>
          <div className="flex gap-2">
            <select
              className="min-w-[240px] rounded border px-2 py-1"
              value={deviceId}
              onChange={event => setDeviceId(event.target.value)}
              disabled={!devices.length}
            >
              {devices.length ? null : (
                <option value="">No devices detected</option>
              )}
              {devices.map(device => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label}
                </option>
              ))}
            </select>
            <button
              className="rounded border px-3 py-1 disabled:opacity-50"
              onClick={loadDevices}
              type="button"
              disabled={!deviceApi?.listInputDevices}
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            className="rounded border px-3 py-1 disabled:opacity-50"
            onClick={handleStart}
            disabled={!isReady || status === 'recording' || !path}
            type="button"
          >
            Start
          </button>
          <button
            className="rounded border px-3 py-1 disabled:opacity-50"
            onClick={handleStop}
            disabled={!isReady || status !== 'recording'}
            type="button"
          >
            Stop
          </button>
          <button
            className="rounded border px-3 py-1 disabled:opacity-50"
            onClick={handleOpen}
            disabled={!lastSavedPath || !devApi.openPath}
            type="button"
          >
            Open File
          </button>
        </div>

        <div className="text-xs">
          <div>Status: {status}</div>
          {lastSavedPath ? <div>Saved: {lastSavedPath}</div> : null}
          {!isReady ? <div>Audio API not available.</div> : null}
          {error ? (
            <div className="text-[var(--ui-status-error)]">Error: {error}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
