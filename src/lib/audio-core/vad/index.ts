export type {
  VadAnalyzeInput,
  VadAnalyzeResult,
  VadFallbackReason,
  VadMetrics,
  VadSegment,
} from './contracts/vadTypes';
export { createBaseVadMetrics } from './contracts/vadTypes';

export type { VadProvider } from './contracts/vadProvider';

export type {
  VadEngineId,
  VadMode,
  VadPipelineConfig,
  VadRuntimeConfig,
} from './contracts/vadConfig';

export type { VadProviderRegistry } from './registry/vadProviderRegistry';
export { createVadProviderRegistry } from './registry/vadProviderRegistry';

export type { VadFallbackDecision } from './registry/vadFallbackPolicy';
export { resolveVadFallbackDecision } from './registry/vadFallbackPolicy';

export type { VadPipelineExecutionResult } from './pipeline/runVadPipeline';
export { runVadPipeline, runVadPipelineWithFallback } from './pipeline/runVadPipeline';

export { normalizeVadSegments } from './postprocess/segmentNormalizer';
export { compactSamplesBySegments } from './postprocess/segmentCompactor';
export { encodeVadOutput } from './postprocess/segmentOutputEncoder';

export { createEnergyVadProvider } from './providers/energy/energyVadProvider';
export { detectEnergyVadSegments } from './providers/energy/energyVadDetector';
export { createEnergyVadMetrics } from './providers/energy/energyVadMetrics';
export type { SileroVadProviderOptions } from './providers/silero/sileroVadProvider';
export { createSileroVadProvider } from './providers/silero/sileroVadProvider';
