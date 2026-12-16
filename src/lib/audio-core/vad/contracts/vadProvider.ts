import type { VadAnalyzeInput, VadAnalyzeResult } from './vadTypes';

export type VadProvider = {
  id: string;
  analyze: (input: VadAnalyzeInput) => Promise<VadAnalyzeResult>;
};
