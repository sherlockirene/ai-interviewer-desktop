// 上下文 TaskSpec 与质量契约绑定关系的行为测试。

import { describe, expect, it } from 'vitest';

import {
  INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1,
  INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1,
} from '../../resultQuality/interviewContextQualityPolicies';
import {
  createInterviewContextJobTaskSpec,
  createInterviewContextResumeTaskSpec,
} from '../interviewContextTaskSpecs';

describe('interview context TaskSpec quality contract', () => {
  it('将简历质量契约直接绑定到简历 TaskSpec', () => {
    const spec = createInterviewContextResumeTaskSpec();

    expect(spec.qualityPolicy).toBe(INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1);
  });

  it('将岗位质量契约直接绑定到岗位 TaskSpec', () => {
    const spec = createInterviewContextJobTaskSpec();

    expect(spec.qualityPolicy).toBe(INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1);
  });
});
