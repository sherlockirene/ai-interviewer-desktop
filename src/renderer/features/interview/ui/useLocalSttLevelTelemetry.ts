import * as React from 'react';
import {
  getSttLevelTelemetrySnapshot,
  subscribeSttLevelTelemetry,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';

type UseLocalSttLevelTelemetryInput = {
  pendingSttAudioLevel?: number;
  pendingSttSpeechActive?: boolean;
  pendingSttWindowBufferedSec?: number;
  pendingSttCloudBufferedSec?: number;
  pendingSttCloudTrackVersion?: number;
};

type UseLocalSttLevelTelemetryOutput = {
  sttAudioLevel: number;
  sttSpeechActive: boolean;
  sttWindowBufferedSec: number;
  sttCloudBufferedSec: number;
  sttStableBufferedSec: number;
  sttCloudTrackVersion: number;
  sttWaveformBins: number[];
  sttRefineState: 'idle' | 'running' | 'patched' | 'degraded';
  sttRefinePatch?: {
    kind: 'drop' | 'tighten' | 'unchanged';
    startMs: number;
    endMs: number;
    seq?: number;
  };
};

export const useLocalSttLevelTelemetry = ({
  pendingSttAudioLevel,
  pendingSttSpeechActive,
  pendingSttWindowBufferedSec,
  pendingSttCloudBufferedSec,
  pendingSttCloudTrackVersion,
}: UseLocalSttLevelTelemetryInput): UseLocalSttLevelTelemetryOutput => {
  const localSnapshot = React.useSyncExternalStore(
    subscribeSttLevelTelemetry,
    getSttLevelTelemetrySnapshot,
    getSttLevelTelemetrySnapshot
  );

  return {
    sttAudioLevel: pendingSttAudioLevel ?? localSnapshot.level,
    sttSpeechActive: pendingSttSpeechActive ?? localSnapshot.speechActive,
    sttWindowBufferedSec:
      pendingSttWindowBufferedSec ?? localSnapshot.bufferedSeconds,
    sttCloudBufferedSec:
      pendingSttCloudBufferedSec ??
      pendingSttWindowBufferedSec ??
      localSnapshot.cloudBufferedSeconds,
    sttStableBufferedSec: localSnapshot.stableBufferedSeconds,
    sttCloudTrackVersion:
      pendingSttCloudTrackVersion ?? localSnapshot.cloudTrackVersion,
    sttWaveformBins: localSnapshot.waveformBins,
    sttRefineState: localSnapshot.refineState,
    sttRefinePatch: localSnapshot.refinePatch,
  };
};
