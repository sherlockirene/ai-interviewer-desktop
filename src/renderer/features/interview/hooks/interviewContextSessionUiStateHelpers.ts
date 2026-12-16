import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import type { SessionUiState } from './interviewContextSessionState';

// ─── Single-target helpers (used by startInterviewContextSideExtraction) ───

type SingleTargetInput = {
  base: SessionUiState;
  target: 'resume' | 'job';
  requestId?: number | null;
  telemetryGroupId?: string | null;
};

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Non-target fields are intentionally preserved from base via spread.
// 高频原始正文不再写入 SessionUiState，统一从请求作用域快照读取。
const buildSingleTargetBaseState = (
  input: SingleTargetInput,
  status: SessionUiState['resumeStatus']
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`is${cap}RawEditing`]: true,
    [`${input.target}Status`]: status,
    [`active${cap}RequestId`]: input.requestId ?? null,
    [`active${cap}TelemetryGroupId`]: input.telemetryGroupId ?? null,
  } as SessionUiState;
};

export const buildSingleTargetLoadingState = (
  input: SingleTargetInput
): SessionUiState =>
  ({
    ...buildSingleTargetBaseState(input, 'loading'),
    [`${input.target}Preview`]: null,
    [`${input.target}Performance`]: null,
  }) as SessionUiState;

export const buildSingleTargetSuccessState = (
  input: SingleTargetInput & {
    preview: NonNullable<SessionUiState['resumePreview']>;
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...buildSingleTargetBaseState(
      { ...input, requestId: null, telemetryGroupId: null },
      'success'
    ),
    [`${input.target}Preview`]: input.preview,
    [`${input.target}Performance`]: input.performance,
    [`is${cap}RawEditing`]: false,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`last${cap}RequestId`]:
      input.base[`active${cap}RequestId` as keyof SessionUiState] ??
      input.base[`last${cap}RequestId` as keyof SessionUiState],
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
  } as SessionUiState;
};

export const buildSingleTargetCancelledState = (
  input: SingleTargetInput & {
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: 'idle',
    [`is${cap}RawEditing`]: true,
    [`${input.target}Performance`]: input.performance,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`last${cap}RequestId`]:
      input.base[`active${cap}RequestId` as keyof SessionUiState] ??
      input.base[`last${cap}RequestId` as keyof SessionUiState],
  } as SessionUiState;
};

/** 构造结果可见但最终业务写入失败的任务局部状态。 */
export const buildSingleTargetPersistenceFailedState = (
  input: SingleTargetInput & {
    /** 已由 TaskSpec 确认有效、允许继续展示的结果预览。 */
    preview: NonNullable<SessionUiState['resumePreview']>;
    /** 当前请求结束时的公共性能统计。 */
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: 'persistence_failed',
    [`${input.target}Preview`]: input.preview,
    [`is${cap}RawEditing`]: false,
    [`${input.target}Performance`]: input.performance,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`last${cap}RequestId`]:
      input.base[`active${cap}RequestId` as keyof SessionUiState] ??
      input.base[`last${cap}RequestId` as keyof SessionUiState],
  } as SessionUiState;
};

export const buildSingleTargetNetworkErrorState = (
  input: SingleTargetInput & {
    hasExtractedData: boolean;
    preview?: NonNullable<SessionUiState['resumePreview']> | null;
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: input.hasExtractedData ? 'partial' : 'error',
    [`is${cap}RawEditing`]: false,
    ...(input.hasExtractedData && input.preview
      ? { [`${input.target}Preview`]: input.preview }
      : {}),
    [`${input.target}Performance`]: input.performance,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`last${cap}RequestId`]:
      input.base[`active${cap}RequestId` as keyof SessionUiState] ??
      input.base[`last${cap}RequestId` as keyof SessionUiState],
  } as SessionUiState;
};

export const buildSingleTargetErrorState = (
  input: SingleTargetInput & {
    preview?: NonNullable<SessionUiState['resumePreview']> | null;
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: 'error',
    [`is${cap}RawEditing`]: false,
    ...(input.preview ? { [`${input.target}Preview`]: input.preview } : {}),
    [`${input.target}Performance`]: input.performance,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`last${cap}RequestId`]:
      input.base[`active${cap}RequestId` as keyof SessionUiState] ??
      input.base[`last${cap}RequestId` as keyof SessionUiState],
  } as SessionUiState;
};

export const buildSingleTargetEmptyResultState = (
  input: SingleTargetInput & {
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: 'error',
    [`is${cap}RawEditing`]: false,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`last${cap}RequestId`]:
      input.base[`active${cap}RequestId` as keyof SessionUiState] ??
      input.base[`last${cap}RequestId` as keyof SessionUiState],
    [`${input.target}Performance`]: input.performance,
  } as SessionUiState;
};
