// Audio pipeline contract for future resample/VAD/segment policy composition.
import type { AudioArtifact, AudioFrame } from '../types';

export type AudioPipelineSnapshotOptions = {
  seconds?: number;
};

export interface AudioPipeline {
  pushFrames(frames: AudioFrame[]): void;
  snapshot(options?: AudioPipelineSnapshotOptions): AudioArtifact | null;
  reset(): void;
}
