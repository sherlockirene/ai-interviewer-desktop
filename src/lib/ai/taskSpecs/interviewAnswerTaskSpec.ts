// Task specification for interview answer requests.

import { interpretStructuredAnswerResult } from '../resultInterpreters/interpretStructuredAnswerResult';
import {
  type RejectedContentPath,
  type TaskResultQuality,
  evaluateTaskResultQuality,
  sanitizeMeaningfulContent,
} from '../resultQuality/taskResultQuality';
import type { TaskResultQualityPolicy } from '../resultQuality/taskResultQuality';
import { parseAiStructuredObject } from '../structuredOutput/parseAiStructuredOutput';
import type {
  AiAnswer,
  AiProviderTransportResult,
  AiQuestionInput,
} from '../types';
import type {
  AiTaskResultContract,
  AiTaskResultResolution,
} from './AiTaskResultContract';
import type { AiTaskSpec } from './AiTaskSpec';
import { selectInterviewAnswerContext } from './interviewAnswerContextPolicy';
import { buildInterviewContextUsage } from './interviewContextUsage';
import { formatCurrentInterviewQuestion, formatInterviewKnowledge } from './formatInterviewKnowledge';
import { INTERVIEW_ANSWER_CONTEXT_INSTRUCTIONS, INTERVIEW_ANSWER_FORMAT_INSTRUCTIONS } from './interviewAnswerInstructions';
import {
  buildStructuredStreamDelta,
  createInitialStructuredStreamSnapshot,
  createStructuredStreamDeltaProjector,
} from './stream/structuredAnswerDeltaAssembler';

/** QA 生成要求完整字段；接收仍由独立质量契约宽容解析部分内容。 */
export const INTERVIEW_ANSWER_OUTPUT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    keyPoints: { type: 'array', items: { type: 'string' } },
    explanation: { type: 'string' },
  },
  required: ['summary', 'keyPoints', 'explanation'],
} as const;

/** QA 任务 V1 质量契约；三个字段都是核心要求，缺失只降低完整度。 */
export const INTERVIEW_ANSWER_QUALITY_POLICY_V1: TaskResultQualityPolicy = {
  version: 'interview-answer-v1',
  groups: [
    {
      id: 'answer-content',
      label: '回答内容',
      weight: 100,
      requirements: [
        { id: 'summary', paths: ['summary'], weight: 30 },
        { id: 'key-points', paths: ['keyPoints[]'], weight: 30 },
        { id: 'explanation', paths: ['explanation'], weight: 40 },
      ],
    },
  ],
};

/**
 * Defines the request/response contract for interview-answer generation.
 */
export const createInterviewAnswerTaskSpec = (): AiTaskSpec<
  AiQuestionInput,
  AiQuestionInput,
  AiProviderTransportResult,
  AiAnswer
> => {
  const streamProjector = createStructuredStreamDeltaProjector();
  const resultContract: AiTaskResultContract<
    AiProviderTransportResult,
    AiAnswer
  > = {
    /** 完整结果和空结果错误都沿用 QA 现有解释器。 */
    resolve: result =>
      resolveInterviewAnswerResult(
        interpretInterviewAnswerTransportResult(result)
      ),
    /** 将通用原始文本增量投影成问答界面需要的字段增量。 */
    projectStreamDelta: delta =>
      streamProjector.append(delta.text, delta.reasoning),
    /** 取消时使用与完整结果相同的 QA 清洗和质量结果包装。 */
    recoverPartial: input => {
      const recovered = recoverInterviewAnswerPartialResult(input);
      return recovered ? resolveInterviewAnswerResult(recovered) : undefined;
    },
  };
  return {
    taskType: 'interview-answer',
    promptContractVersion: 'interview-answer-prompt-v2',
    qualityPolicy: INTERVIEW_ANSWER_QUALITY_POLICY_V1,
    contextPolicy: { selectInput: selectInterviewAnswerContext },
    composeRequest: ({
      shortTermMessageCount: _shortTermMessageCount,
      longTermMemory: _longTermMemory,
      ...input
    }) => ({
      ...input,
      ...(input.messages ? {
        messages: input.messages.map((message, index) => {
          if (_longTermMemory && index === _longTermMemory.messageIndex && message.content === `Memory context:\n${_longTermMemory.chunks.join('\n\n')}`) return { ...message, content: formatInterviewKnowledge(_longTermMemory.chunks) };
          if (index === input.messages!.length - 1 && message.role === 'user' && message.content === input.question.trim()) return { ...message, content: formatCurrentInterviewQuestion(message.content) };
          return message;
        }),
      } : {}),
      contextUsage: buildInterviewContextUsage({ ...input, shortTermMessageCount: _shortTermMessageCount, longTermMemory: _longTermMemory }),
      // 中文：通用请求信封不会隐式拼装面试上下文，由问答任务显式交付。
      taskInstructions: [
        INTERVIEW_ANSWER_CONTEXT_INSTRUCTIONS,
        INTERVIEW_ANSWER_FORMAT_INSTRUCTIONS,
        input.interviewContext?.trim()
          ? `--- Interview Context ---\n${input.interviewContext.trim()}`
          : undefined,
      ].filter(Boolean).join('\n\n'),
      outputJsonSchema: INTERVIEW_ANSWER_OUTPUT_JSON_SCHEMA,
    }),
    resultContract,
  };
};

/** 将 QA 领域结果包装为公共执行器内部使用的统一结果语义。 */
const resolveInterviewAnswerResult = (
  /** 已完成字段清洗与质量计算的 QA 结果。 */
  result: AiAnswer
): AiTaskResultResolution<AiAnswer> => ({
  result,
  state: result.quality?.state === 'partial' ? 'partial' : 'complete',
  ...(result.quality ? { quality: result.quality } : {}),
  ...(result.qualityDiagnostics
    ? { diagnostics: result.qualityDiagnostics }
    : {}),
});

const recoverInterviewAnswerPartialResult = (input: {
  /** Provider 已累计的、可能尚未闭合的 QA JSON 文本。 */
  rawText: string;
  /** Provider 已累计的 reasoning 文本。 */
  reasoning?: string;
}): AiAnswer | undefined => {
  const structured = buildStructuredStreamDelta(
    input.rawText,
    createInitialStructuredStreamSnapshot(),
    input.reasoning
  );
  if (!structured) {
    return undefined;
  }

  const cleaned = cleanInterviewAnswerPayload({
    summary: structured.next.summary,
    keyPoints: structured.next.keyPoints,
    explanation: structured.next.explanation,
  });
  const answer = buildInterviewAnswer(cleaned, {
    reasoning: input.reasoning,
  });
  return answer.quality?.state === 'empty' ? undefined : answer;
};

const interpretInterviewAnswerTransportResult = (
  /** Provider 返回的原始问答 JSON 与传输元数据。 */
  result: AiProviderTransportResult
): AiAnswer => {
  const payload = parseAiStructuredObject(
    result.rawText,
    {},
    'invalid_interview_answer'
  );
  const cleaned = cleanInterviewAnswerPayload(payload);
  const baseAnswer = buildInterviewAnswer(cleaned, result);
  const quality = baseAnswer.quality;
  if (quality.state === 'empty') {
    throw Object.assign(new Error('AI provider returned empty answer.'), {
      code: 'invalid_ai_result' as const,
      reason: 'empty_response' as const,
      quality,
      qualityDiagnostics: baseAnswer.qualityDiagnostics,
    });
  }
  return quality.state === 'complete'
    ? interpretStructuredAnswerResult(baseAnswer)
    : baseAnswer;
};

const buildInterviewAnswer = (
  /** QA 任务清洗后准备交给界面的字段。 */
  cleaned: CleanInterviewAnswerPayload,
  /** Provider 可选元数据；部分恢复时只会提供 reasoning。 */
  metadata: Pick<
    AiProviderTransportResult,
    'reasoning' | 'usage' | 'provider' | 'model'
  > = {}
): AiAnswer & {
  /** QA 结果必须携带已计算的质量契约，供完整结果和部分结果共用。 */
  quality: TaskResultQuality;
} => {
  const quality = evaluateTaskResultQuality({
    data: {
      summary: cleaned.summary,
      keyPoints: cleaned.keyPoints,
      explanation: cleaned.explanation,
    },
    policy: INTERVIEW_ANSWER_QUALITY_POLICY_V1,
  });
  return {
    summary: cleaned.summary,
    keyPoints: cleaned.keyPoints,
    explanation: cleaned.explanation,
    ...(metadata.reasoning ? { reasoning: metadata.reasoning } : {}),
    ...(metadata.usage ? { usage: metadata.usage } : {}),
    ...(metadata.provider ? { provider: metadata.provider } : {}),
    ...(metadata.model ? { model: metadata.model } : {}),
    quality,
    qualityDiagnostics: {
      acceptedPaths: quality.acceptedPaths,
      rejectedPaths: cleaned.rejectedPaths,
      extensionPaths: quality.extensionPaths,
    },
  };
};

/** QA 任务清洗后的字段结果；不把无效字段传给 UI。 */
type CleanInterviewAnswerPayload = {
  /** 有效摘要文本；无效时为空。 */
  summary: string;
  /** 有效关键点文本；无效元素被删除。 */
  keyPoints: string[];
  /** 有效解释文本；无效时为空。 */
  explanation: string;
  /** 被清洗器拒绝的字段诊断。 */
  rejectedPaths: RejectedContentPath[];
};

const cleanInterviewAnswerPayload = (
  /** 公共结构解析得到的 QA 根对象。 */
  payload: Record<string, unknown>
): CleanInterviewAnswerPayload => {
  const rejectedPaths: RejectedContentPath[] = [];
  const cleanText = (field: 'summary' | 'explanation'): string => {
    const value = payload[field];
    if (typeof value !== 'string') {
      rejectedPaths.push({
        path: field,
        reason: value == null ? 'nullish' : 'invalid_type',
      });
      return '';
    }
    const sanitized = sanitizeMeaningfulContent(value);
    rejectedPaths.push(
      ...sanitized.rejectedPaths.map(rejection => ({
        ...rejection,
        path: field,
      }))
    );
    return typeof sanitized.value === 'string' ? sanitized.value : '';
  };

  const rawKeyPoints = payload.keyPoints;
  const keyPoints: string[] = [];
  if (!Array.isArray(rawKeyPoints)) {
    rejectedPaths.push({
      path: 'keyPoints',
      reason: rawKeyPoints == null ? 'nullish' : 'invalid_type',
    });
  } else {
    rawKeyPoints.forEach((value, index) => {
      if (typeof value !== 'string') {
        rejectedPaths.push({
          path: `keyPoints[${index}]`,
          reason: value == null ? 'nullish' : 'invalid_type',
        });
        return;
      }
      const sanitized = sanitizeMeaningfulContent(value);
      if (typeof sanitized.value === 'string') {
        keyPoints.push(sanitized.value);
      }
      rejectedPaths.push(
        ...sanitized.rejectedPaths.map(rejection => ({
          ...rejection,
          path: `keyPoints[${index}]`,
        }))
      );
    });
    if (keyPoints.length === 0) {
      rejectedPaths.push({ path: 'keyPoints', reason: 'empty_array' });
    }
  }

  return {
    summary: cleanText('summary'),
    keyPoints,
    explanation: cleanText('explanation'),
    rejectedPaths,
  };
};
