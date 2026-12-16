import type { VadPipelineConfig } from '../contracts/vadConfig';
import type { VadEngineId } from '../contracts/vadConfig';
import type { VadAnalyzeInput, VadAnalyzeResult } from '../contracts/vadTypes';
import { resolveVadFallbackDecision } from '../registry/vadFallbackPolicy';
import type { VadProviderRegistry } from '../registry/vadProviderRegistry';

export const runVadPipeline = async (input: {
  config: VadPipelineConfig;
  analyzeInput: VadAnalyzeInput;
  registry: VadProviderRegistry;
}): Promise<VadAnalyzeResult | null> => {
  const provider = input.registry.get(input.config.engine);
  if (!provider) {
    return null;
  }
  return provider.analyze(input.analyzeInput);
};

export type VadPipelineExecutionResult = {
  primaryResult: VadAnalyzeResult | null;
  selectedResult: VadAnalyzeResult | null;
  fallbackResult: VadAnalyzeResult | null;
  usedFallback: boolean;
};

export const runVadPipelineWithFallback = async (input: {
  config: VadPipelineConfig;
  analyzeInput: VadAnalyzeInput;
  registry: VadProviderRegistry;
  fallbackEngine?: VadEngineId;
}): Promise<VadPipelineExecutionResult> => {
  const primaryResult = await runVadPipeline({
    config: input.config,
    analyzeInput: input.analyzeInput,
    registry: input.registry,
  });

  if (!input.fallbackEngine || input.fallbackEngine === input.config.engine) {
    return {
      primaryResult,
      selectedResult: primaryResult,
      fallbackResult: null,
      usedFallback: false,
    };
  }

  if (!primaryResult) {
    if (input.config.mode !== 'replace') {
      return {
        primaryResult,
        selectedResult: null,
        fallbackResult: null,
        usedFallback: false,
      };
    }

    const fallbackResult = await runVadPipeline({
      config: {
        engine: input.fallbackEngine,
        mode: input.config.mode,
        shadowEnabled: false,
      },
      analyzeInput: input.analyzeInput,
      registry: input.registry,
    });

    return {
      primaryResult,
      selectedResult: fallbackResult,
      fallbackResult,
      usedFallback: Boolean(fallbackResult),
    };
  }

  const decision = resolveVadFallbackDecision({
    mode: input.config.mode,
    primaryResult,
  });

  if (!decision.fallbackToSecondary) {
    return {
      primaryResult,
      selectedResult: primaryResult,
      fallbackResult: null,
      usedFallback: false,
    };
  }

  const fallbackResult = await runVadPipeline({
    config: {
      engine: input.fallbackEngine,
      mode: input.config.mode,
      shadowEnabled: false,
    },
    analyzeInput: input.analyzeInput,
    registry: input.registry,
  });

  return {
    primaryResult,
    selectedResult: fallbackResult,
    fallbackResult,
    usedFallback: Boolean(fallbackResult),
  };
};
