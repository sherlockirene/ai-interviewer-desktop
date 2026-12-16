export type VadEngineId = 'energy' | 'silero';

export type VadMode = 'shadow' | 'replace';

export type VadPipelineConfig = {
  engine: VadEngineId;
  mode: VadMode;
  shadowEnabled: boolean;
};

export type VadRuntimeConfig = {
  initTimeoutMs: number;
  inferenceTimeoutMs: number;
};
