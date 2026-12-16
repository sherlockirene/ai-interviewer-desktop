// Task specifications for interview-context extraction requests.

import type {
  JobDescriptionExtractionResult,
  ResumeExtractionResult,
} from '../extraction';
import type { ExtractionQualityDiagnostics } from '../extraction/contracts';
import { buildJobExtractionPrompt } from '../extraction/prompts/jobPrompt';
import { buildResumeExtractionPrompt } from '../extraction/prompts/resumePrompt';
import { interpretJobExtractionResult } from '../resultInterpreters/interpretJobExtractionResult';
import { interpretResumeExtractionResult } from '../resultInterpreters/interpretResumeExtractionResult';
import {
  INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1,
  INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1,
} from '../resultQuality/interviewContextQualityPolicies';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
  AiRequestMeta,
} from '../types';
import type { TaskResultQuality } from '../resultQuality/taskResultQuality';
import type { AiTaskSpec } from './AiTaskSpec';
import type {
  AiTaskResultContract,
  AiTaskResultResolution,
} from './AiTaskResultContract';

type ExtractionTaskInput = {
  /** 待解析的完整简历或岗位原文。 */
  text: string;
  /** 当前面试会话 ID，仅用于取消和遥测作用域。 */
  sessionId?: string;
  /** 上层已经生成的请求元数据。 */
  requestMeta?: AiRequestMeta;
};

type ExtractionResultWithQuality = {
  /** 当前上下文任务的版本化质量结果。 */
  quality?: TaskResultQuality;
  /** 当前上下文任务的字段级质量诊断。 */
  qualityDiagnostics?: ExtractionQualityDiagnostics;
};

/** 将现有上下文解释结果包装为统一的任务结果语义。 */
const resolveExtractionResult = <TResult extends ExtractionResultWithQuality>(
  /** 已由当前上下文解释器生成的领域结果。 */
  result: TResult
): AiTaskResultResolution<TResult> => ({
  result,
  state: result.quality?.state === 'partial' ? 'partial' : 'complete',
  ...(result.quality ? { quality: result.quality } : {}),
  ...(result.qualityDiagnostics
    ? { diagnostics: result.qualityDiagnostics }
    : {}),
});

/** 用现有简历/岗位解释器创建统一结果契约，不复制 extraction 解析算法。 */
const createExtractionResultContract = <
  TResult extends ExtractionResultWithQuality,
>(input: {
  /** 当前上下文任务已经验证的原始结果解释器。 */
  interpret: (result: AiProviderTransportResult) => TResult;
  /** 当前上下文任务的原始文本展示投影。 */
  projectStreamDelta: (delta: {
    /** Provider 原始文本增量。 */
    text: string;
    /** Provider 当前累计 reasoning。 */
    reasoning?: string;
  }) => unknown | null;
}): AiTaskResultContract<AiProviderTransportResult, TResult> => ({
  /** 完整结果直接复用现有 extraction 解释器。 */
  resolve: rawResult => resolveExtractionResult(input.interpret(rawResult)),
  /** 上下文流式界面继续展示原始文本增量，不提前解析业务字段。 */
  projectStreamDelta: input.projectStreamDelta,
  /** 取消、超时或网络失败时用同一解释器尝试恢复有效上下文结果。 */
  recoverPartial: partialInput => {
    try {
      return resolveExtractionResult(
        input.interpret({
          rawText: partialInput.rawText,
          ...(partialInput.reasoning
            ? { reasoning: partialInput.reasoning }
            : {}),
        })
      );
    } catch {
      return undefined;
    }
  },
});

/**
 * 上下文提取的 Provider 输出契约；顶层字段允许缺失，由任务解释器决定有效性。
 * contextPrompt 只在本地根据清洗后的结构字段生成，不属于模型输出契约。
 */
const INTERVIEW_CONTEXT_EXTRACTION_OUTPUT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    /** 模型提取的动态领域字段，缺失时由质量契约判定为空或部分结果。 */
    extractedInfo: {
      type: 'object',
      additionalProperties: true,
    },
    /** 面向上下文卡片的标题，缺失时由解释器使用任务默认值。 */
    generatedTitle: { type: 'string' },
    /** 面向用户展示的摘要，缺失或无效时由解释器生成本地回退摘要。 */
    compactSummary: { type: 'string' },
  },
  /** 顶层字段全部允许缺失，以支持摘要-only 和结构不完整的有效结果。 */
  required: [],
} as const;

/** 简历提取的完整供应商 JSON Schema。 */
export const INTERVIEW_CONTEXT_RESUME_OUTPUT_JSON_SCHEMA =
  INTERVIEW_CONTEXT_EXTRACTION_OUTPUT_JSON_SCHEMA;

/** 岗位提取的完整供应商 JSON Schema。 */
export const INTERVIEW_CONTEXT_JOB_OUTPUT_JSON_SCHEMA =
  INTERVIEW_CONTEXT_EXTRACTION_OUTPUT_JSON_SCHEMA;

const buildExtractionTaskRequestMeta = (input: {
  /** 上层提供的分组和取消策略。 */
  baseRequestMeta?: AiRequestMeta;
  /** 当前会话标识。 */
  sessionId?: string;
  /** 当前上下文提取任务类型。 */
  taskType: 'interview-context-resume' | 'interview-context-job';
}): AiRequestMeta => {
  const { baseRequestMeta, sessionId, taskType } = input;
  const scopePrefix =
    taskType === 'interview-context-resume'
      ? 'interview-context-resume'
      : 'interview-context-job';

  return {
    ...(baseRequestMeta?.groupId ? { groupId: baseRequestMeta.groupId } : {}),
    cancelPolicy: baseRequestMeta?.cancelPolicy ?? 'supersede',
    taskType,
    scopeKey: sessionId ? `${scopePrefix}:${sessionId}` : scopePrefix,
  };
};

export const createInterviewContextResumeTaskSpec = (): AiTaskSpec<
  ExtractionTaskInput,
  AiQuestionInput,
  AiProviderTransportResult,
  ResumeExtractionResult
> => {
  const qualityPolicy = INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1;
  const interpret = (result: AiProviderTransportResult) =>
    interpretResumeExtractionResult(result, qualityPolicy);
  return {
    taskType: 'interview-context-resume',
    promptContractVersion: 'interview-context-resume-v2',
    qualityPolicy,
    contextPolicy: {
      selectInput: (input, context) => {
        context.tools.assertWithinBudget(input.text, context.inputBudgetTokens);
        return input;
      },
    },
    composeRequest: input => ({
      question: buildResumeExtractionPrompt(input.text),
      requestMeta: buildExtractionTaskRequestMeta({
        baseRequestMeta: input.requestMeta,
        sessionId: input.sessionId,
        taskType: 'interview-context-resume',
      }),
      resourcePolicy: { latencyClass: 'background' },
      outputJsonSchema: INTERVIEW_CONTEXT_RESUME_OUTPUT_JSON_SCHEMA,
    }),
    resultContract: createExtractionResultContract({
      interpret,
      projectStreamDelta: delta => delta,
    }),
  };
};

export const createInterviewContextJobTaskSpec = (): AiTaskSpec<
  ExtractionTaskInput,
  AiQuestionInput,
  AiProviderTransportResult,
  JobDescriptionExtractionResult
> => {
  const qualityPolicy = INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1;
  const interpret = (result: AiProviderTransportResult) =>
    interpretJobExtractionResult(result, qualityPolicy);
  return {
    taskType: 'interview-context-job',
    promptContractVersion: 'interview-context-job-v2',
    qualityPolicy,
    contextPolicy: {
      selectInput: (input, context) => {
        context.tools.assertWithinBudget(input.text, context.inputBudgetTokens);
        return input;
      },
    },
    composeRequest: input => ({
      question: buildJobExtractionPrompt(input.text),
      requestMeta: buildExtractionTaskRequestMeta({
        baseRequestMeta: input.requestMeta,
        sessionId: input.sessionId,
        taskType: 'interview-context-job',
      }),
      resourcePolicy: { latencyClass: 'background' },
      outputJsonSchema: INTERVIEW_CONTEXT_JOB_OUTPUT_JSON_SCHEMA,
    }),
    resultContract: createExtractionResultContract({
      interpret,
      projectStreamDelta: delta => delta,
    }),
  };
};
