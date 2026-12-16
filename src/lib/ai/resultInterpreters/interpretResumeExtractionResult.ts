// Resume extraction interpreter for normalized extraction payloads.

import type { ExtractedResumeInfo } from '../../../shared/interview-context/types';
import type { ResumeExtractionResult } from '../extraction/contracts';
import type { ExtractionProviderResult } from '../extraction/extractionPayloadParser';
import { INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1 } from '../resultQuality/interviewContextQualityPolicies';
import type { TaskResultQualityPolicy } from '../resultQuality/taskResultQuality';
import { interpretExtractionResult } from './extractionInterpreterShared';

const buildFallbackSummary = (extractedInfo: ExtractedResumeInfo): string => {
  const name = extractedInfo.name || extractedInfo.candidateName || '';
  const position = extractedInfo.position || extractedInfo.title || '';
  if (name && position) {
    return `${name}，应聘${position}`;
  }
  if (name) {
    return `候选人${name}`;
  }
  return '暂无简介';
};

/**
 * Interprets provider output into the normalized resume extraction result.
 */
export const interpretResumeExtractionResult = (
  /** Provider transport 或兼容期旧结果。 */
  result: ExtractionProviderResult,
  /** 当前上下文 TaskSpec 绑定的质量契约。 */
  qualityPolicy: TaskResultQualityPolicy =
    INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1
): ResumeExtractionResult =>
  interpretExtractionResult<ExtractedResumeInfo>(result, {
    defaults: {
      generatedTitle: '候选人简历',
    },
    buildFallbackSummary,
    qualityPolicy,
    target: 'resume',
  });
