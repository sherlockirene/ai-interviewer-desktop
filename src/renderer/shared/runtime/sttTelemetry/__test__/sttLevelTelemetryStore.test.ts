import { describe, expect, it } from 'vitest';
import {
  __resetSttLevelTelemetryStoreForTests,
  getSttLevelTelemetrySnapshot,
  publishSttLevelTelemetry,
} from '../sttLevelTelemetryStore';

describe('sttLevelTelemetryStore', () => {
  it('ignores stale payload when cloud track version regresses', () => {
    __resetSttLevelTelemetryStoreForTests();

    publishSttLevelTelemetry({
      level: 0.6,
      speechActive: true,
      bufferedSeconds: 18,
      cloudBufferedSeconds: 18,
      cloudTrackVersion: 12,
      waveformBins: Array.from({ length: 48 }, () => 0.6),
      refine: {
        state: 'running',
      },
    });
    publishSttLevelTelemetry({
      level: 0.2,
      speechActive: false,
      bufferedSeconds: 2,
      cloudBufferedSeconds: 2,
      cloudTrackVersion: 4,
      waveformBins: Array.from({ length: 48 }, () => 0.2),
      refine: {
        state: 'idle',
      },
    });

    const snapshot = getSttLevelTelemetrySnapshot();
    expect(snapshot.cloudTrackVersion).toBe(12);
    expect(snapshot.cloudBufferedSeconds).toBe(18);
    expect(snapshot.speechActive).toBe(true);
    expect(snapshot.refineState).toBe('running');
  });

  it('ignores unversioned rollback payload after versioned cloud track updates', () => {
    __resetSttLevelTelemetryStoreForTests();

    publishSttLevelTelemetry({
      level: 0.5,
      speechActive: true,
      bufferedSeconds: 24,
      cloudBufferedSeconds: 24,
      cloudTrackVersion: 30,
      waveformBins: Array.from({ length: 48 }, (_, index) =>
        index >= 20 && index < 30 ? 0.5 : 0
      ),
      refine: {
        state: 'running',
      },
    });
    publishSttLevelTelemetry({
      level: 0.1,
      speechActive: false,
      bufferedSeconds: 3,
      cloudBufferedSeconds: 3,
      waveformBins: Array.from({ length: 48 }, () => 0),
      refine: {
        state: 'idle',
      },
    });

    const snapshot = getSttLevelTelemetrySnapshot();
    expect(snapshot.cloudTrackVersion).toBe(30);
    expect(snapshot.cloudBufferedSeconds).toBe(24);
    expect(snapshot.refineState).toBe('running');
  });

  it('ignores unversioned jump payload after versioned baseline reset', () => {
    __resetSttLevelTelemetryStoreForTests();

    publishSttLevelTelemetry({
      level: 0.5,
      speechActive: true,
      bufferedSeconds: 26,
      cloudBufferedSeconds: 26,
      cloudTrackVersion: 50,
      waveformBins: Array.from({ length: 48 }, () => 0.5),
      refine: { state: 'running' },
    });
    publishSttLevelTelemetry({
      level: 0,
      speechActive: false,
      bufferedSeconds: 0,
      cloudBufferedSeconds: 0,
      cloudTrackVersion: 51,
      waveformBins: Array.from({ length: 48 }, () => 0),
      refine: { state: 'idle' },
    });
    publishSttLevelTelemetry({
      level: 0.2,
      speechActive: false,
      bufferedSeconds: 26,
      cloudBufferedSeconds: 26,
      waveformBins: Array.from({ length: 48 }, () => 0.4),
      refine: { state: 'running' },
    });

    const snapshot = getSttLevelTelemetrySnapshot();
    expect(snapshot.cloudTrackVersion).toBe(51);
    expect(snapshot.cloudBufferedSeconds).toBe(0);
    expect(snapshot.refineState).toBe('idle');
  });

  it('accepts reset-to-zero snapshot even when cloudTrackVersion regresses', () => {
    __resetSttLevelTelemetryStoreForTests();

    publishSttLevelTelemetry({
      level: 0.7,
      speechActive: true,
      bufferedSeconds: 30,
      cloudBufferedSeconds: 30,
      cloudTrackVersion: 20,
      waveformBins: Array.from({ length: 48 }, () => 0.7),
      refine: { state: 'idle' },
    });
    // Simulate error stop: reset snapshot with version 0
    publishSttLevelTelemetry({
      level: 0,
      speechActive: false,
      bufferedSeconds: 0,
      cloudBufferedSeconds: 0,
      stableBufferedSeconds: 0,
      cloudTrackVersion: 0,
      waveformBins: Array.from({ length: 48 }, () => 0),
      refine: { state: 'idle' },
    });

    const snapshot = getSttLevelTelemetrySnapshot();
    expect(snapshot.level).toBe(0);
    expect(snapshot.speechActive).toBe(false);
    expect(snapshot.bufferedSeconds).toBe(0);
    expect(snapshot.waveformBins.every(v => v === 0)).toBe(true);
  });
});
