// Stage-aware failure helpers for preload AI request execution.

export type AiTaskFailurePhase =
  | 'selection'
  | 'control_plane'
  | 'provider_call';

type AiTaskStageError = {
  __aiTaskStageError: true;
  phase: AiTaskFailurePhase;
  cause: unknown;
};

/**
 * 中文注释：为失败附加阶段来源，避免后续收口只能依赖上下文推断。
 */
export const createAiTaskStageError = (
  phase: AiTaskFailurePhase,
  cause: unknown
): AiTaskStageError => ({
  __aiTaskStageError: true,
  phase,
  cause,
});

export const unwrapAiTaskStageError = (error: unknown): {
  phase: AiTaskFailurePhase | null;
  cause: unknown;
} => {
  if (
    error &&
    typeof error === 'object' &&
    '__aiTaskStageError' in error &&
    (error as { __aiTaskStageError?: unknown }).__aiTaskStageError === true &&
    'phase' in error &&
    'cause' in error
  ) {
    const stageError = error as AiTaskStageError;
    return {
      phase: stageError.phase,
      cause: stageError.cause,
    };
  }
  return {
    phase: null,
    cause: error,
  };
};
