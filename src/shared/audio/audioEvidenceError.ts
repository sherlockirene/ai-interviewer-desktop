// 跨 preload、公共音频管道和 Renderer 的音频证据错误契约。
import type { AppError } from 'shared/appError';

/** 中文：公共音频证据生命周期中可被 UI 观测的失败阶段。 */
export type AudioEvidenceFailureStage =
  | 'start'
  | 'append'
  | 'stop'
  | 'finalize';

/** 中文：底层音频证据实现向边界报告原始失败的监听器。 */
export type AudioEvidenceFailureListener = (
  /** 中文：失败发生的公共证据生命周期阶段。 */
  stage: AudioEvidenceFailureStage,
  /** 中文：底层捕获、处理或保存异常。 */
  error: unknown
) => void;

/** 中文：把底层文件、VAD 或持久化异常转换为统一可重试错误。 */
export const createAudioEvidenceFailure = (
  /** 中文：失败发生的公共证据生命周期阶段。 */
  stage: AudioEvidenceFailureStage,
  /** 中文：底层捕获、处理或写入实现抛出的原始异常。 */
  error: unknown
): AppError => ({
  code: 'retryable',
  reason: `audio_evidence_${stage}_failed`,
  message: error instanceof Error ? error.message : String(error),
});
