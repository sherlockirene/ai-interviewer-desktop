// Job-description extraction interpreter for normalized extraction payloads.

import type { ExtractedJobInfo } from '../../../shared/interview-context/types';
import type { JobDescriptionExtractionResult } from '../extraction/contracts';
import type { ExtractionProviderResult } from '../extraction/extractionPayloadParser';
import { INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1 } from '../resultQuality/interviewContextQualityPolicies';
import type { TaskResultQualityPolicy } from '../resultQuality/taskResultQuality';
import { interpretExtractionResult } from './extractionInterpreterShared';

const buildFallbackSummary = (extractedInfo: ExtractedJobInfo): string => {
  // Use Schema C field names (position, company)
  const position = extractedInfo.position || '';
  const company = extractedInfo.company || '';
  if (position && company) {
    return `${company}招聘${position}`;
  }
  if (position) {
    return `招聘${position}`;
  }
  return '暂无简介';
};

/**
 * Interprets provider output into the normalized job extraction result.
 */
export const interpretJobExtractionResult = (
  /** Provider transport 或兼容期旧结果。 */
  result: ExtractionProviderResult,
  /** 当前上下文 TaskSpec 绑定的质量契约。 */
  qualityPolicy: TaskResultQualityPolicy =
    INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1
): JobDescriptionExtractionResult =>
  interpretExtractionResult<ExtractedJobInfo>(result, {
    defaults: {
      generatedTitle: '岗位描述',
    },
    buildFallbackSummary,
    qualityPolicy,
    target: 'job',
  });
