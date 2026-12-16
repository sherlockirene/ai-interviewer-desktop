import type { AiQuestionInput, AiQuestionImageEvidence } from '../types';

/**
 * Extract normalized image refs from request input evidence.
 */
export const extractImagePathsFromInput = (
  input: AiQuestionInput
): string[] => {
  const imageEvidence = input.inputEvidence?.filter(
    (e): e is AiQuestionImageEvidence => e.kind === 'image'
  );
  const refs = imageEvidence?.map(e => e.imageRef.trim()) ?? [];
  return refs.filter(ref => ref.length > 0);
};
