import type { VadMode } from '../contracts/vadConfig';
import type { VadAnalyzeResult } from '../contracts/vadTypes';

export type VadFallbackDecision = {
  usePrimaryResult: boolean;
  fallbackToSecondary: boolean;
  emitShadowLog: boolean;
};

export const resolveVadFallbackDecision = (input: {
  mode: VadMode;
  primaryResult: VadAnalyzeResult;
}): VadFallbackDecision => {
  if (input.mode === 'shadow') {
    return {
      usePrimaryResult: true,
      fallbackToSecondary: false,
      emitShadowLog: true,
    };
  }

  if (input.primaryResult.ok) {
    return {
      usePrimaryResult: true,
      fallbackToSecondary: false,
      emitShadowLog: false,
    };
  }

  return {
    usePrimaryResult: false,
    fallbackToSecondary: true,
    emitShadowLog: false,
  };
};
