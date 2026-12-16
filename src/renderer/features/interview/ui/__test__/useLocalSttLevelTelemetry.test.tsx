// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  __resetSttLevelTelemetryStoreForTests,
  publishSttLevelTelemetry,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import { useLocalSttLevelTelemetry } from '../useLocalSttLevelTelemetry';

type HookInput = Parameters<typeof useLocalSttLevelTelemetry>[0];

type HookSnapshot = ReturnType<typeof useLocalSttLevelTelemetry> | null;

let latestSnapshot: HookSnapshot = null;
let activeRoot: ReturnType<typeof createRoot> | null = null;

const Probe = (props: HookInput) => {
  latestSnapshot = useLocalSttLevelTelemetry(props);
  return null;
};

const renderProbe = (props: HookInput) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  activeRoot = root;
  act(() => {
    root.render(React.createElement(Probe, props));
  });
};

afterEach(() => {
  if (activeRoot) {
    act(() => {
      activeRoot?.unmount();
    });
    activeRoot = null;
  }
  latestSnapshot = null;
  (window as { App?: unknown }).App = undefined;
  __resetSttLevelTelemetryStoreForTests();
});

describe('useLocalSttLevelTelemetry', () => {
  it('prefers external telemetry values when provided', () => {
    const onLevel = vi.fn();
    (window as { App?: unknown }).App = {
      stt: {
        onLevel,
      },
    };

    renderProbe({
      pendingSttAudioLevel: 0.66,
      pendingSttSpeechActive: true,
      pendingSttWindowBufferedSec: 4.4,
      pendingSttCloudBufferedSec: 3.3,
    });

    expect(onLevel).not.toHaveBeenCalled();
    expect(latestSnapshot?.sttAudioLevel).toBe(0.66);
    expect(latestSnapshot?.sttSpeechActive).toBe(true);
    expect(latestSnapshot?.sttWindowBufferedSec).toBe(4.4);
    expect(latestSnapshot?.sttCloudBufferedSec).toBe(3.3);
  });

  it('subscribes local telemetry when external values are missing', () => {
    renderProbe({});
    act(() => {
      publishSttLevelTelemetry({
        level: 0.273,
        bufferedSeconds: 8,
        speechActive: undefined,
      });
    });

    expect(latestSnapshot?.sttAudioLevel).toBe(0.27);
    expect(latestSnapshot?.sttSpeechActive).toBe(true);
    expect(latestSnapshot?.sttWindowBufferedSec).toBe(8);
    expect(latestSnapshot?.sttCloudBufferedSec).toBe(8);
  });

  it('still subscribes local level telemetry when only buffered seconds is provided', () => {
    renderProbe({
      pendingSttWindowBufferedSec: 12,
    });
    act(() => {
      publishSttLevelTelemetry({
        level: 0.65,
        bufferedSeconds: 5,
        speechActive: undefined,
      });
    });

    expect(latestSnapshot?.sttAudioLevel).toBe(0.65);
    expect(latestSnapshot?.sttSpeechActive).toBe(true);
    expect(latestSnapshot?.sttWindowBufferedSec).toBe(12);
    expect(latestSnapshot?.sttCloudBufferedSec).toBe(12);
  });

  it('does not rely on window.App level listener', () => {
    (window as { App?: unknown }).App = {};
    renderProbe({});
    act(() => {
      publishSttLevelTelemetry({
        level: 0.52,
        bufferedSeconds: 3.2,
        speechActive: true,
      });
    });
    expect(latestSnapshot?.sttAudioLevel).toBe(0.52);
    expect(latestSnapshot?.sttSpeechActive).toBe(true);
    expect(latestSnapshot?.sttWindowBufferedSec).toBe(3.2);
    expect(latestSnapshot?.sttCloudBufferedSec).toBe(3.2);
  });

  it('overrides only cloud buffered seconds when pending cloud value is provided', () => {
    renderProbe({
      pendingSttCloudBufferedSec: 9.5,
    });
    act(() => {
      publishSttLevelTelemetry({
        level: 0.37,
        bufferedSeconds: 2.4,
        cloudBufferedSeconds: 2.1,
        speechActive: true,
      });
    });

    expect(latestSnapshot?.sttAudioLevel).toBe(0.37);
    expect(latestSnapshot?.sttSpeechActive).toBe(true);
    expect(latestSnapshot?.sttWindowBufferedSec).toBe(2.4);
    expect(latestSnapshot?.sttCloudBufferedSec).toBe(9.5);
  });

  it('reads refine telemetry from local store snapshot', () => {
    renderProbe({});
    act(() => {
      publishSttLevelTelemetry({
        level: 0.5,
        bufferedSeconds: 6,
        cloudBufferedSeconds: 6,
        speechActive: true,
        refine: {
          state: 'patched',
          patch: {
            kind: 'drop',
            startMs: 800,
            endMs: 1600,
          },
        },
      });
    });

    expect(latestSnapshot?.sttRefineState).toBe('patched');
    expect(latestSnapshot?.sttRefinePatch).toEqual({
      kind: 'drop',
      startMs: 800,
      endMs: 1600,
    });
    expect(latestSnapshot?.sttCloudTrackVersion).toBe(0);
  });

  it('reads cloud track version from local telemetry', () => {
    renderProbe({});
    act(() => {
      publishSttLevelTelemetry({
        level: 0.45,
        bufferedSeconds: 60,
        cloudBufferedSeconds: 60,
        cloudTrackVersion: 88,
        speechActive: true,
      });
    });

    expect(latestSnapshot?.sttCloudTrackVersion).toBe(88);
  });
});
