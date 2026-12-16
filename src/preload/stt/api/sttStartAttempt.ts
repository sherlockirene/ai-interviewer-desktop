import type { AudioCaptureSession } from 'lib/audio/capture/AudioCaptureSession';
import type { resolveCaptureConfig } from '../config/resolver';

/** 中文：一次 STT 启动尝试的异步资源和取消状态。 */
export type SttStartAttempt = {
  /** 中文：用户是否已经请求取消本次尚未完成的启动。 */
  cancelled: boolean;
  /** 中文：本次启动已经创建、需要在取消时释放的音频采集会话。 */
  preparedAudioSession: AudioCaptureSession | null;
  /** 中文：是否已经发起过本次启动的采集释放，防止 stop/catch 双重清理。 */
  preparationCancelled: boolean;
  /** 中文：取消通知；让权限、采集或 Provider 等待立即结束。 */
  cancellation: Promise<void>;
  /** 中文：只触发一次本次启动的取消通知。 */
  cancel: () => void;
};

/** 中文：创建一份独立的启动尝试状态，绑定 Start 到 Stop 的异步生命周期。 */
export const createSttStartAttempt = (): SttStartAttempt => {
  let resolveCancellation: (() => void) | undefined;
  const cancellation = new Promise<void>(resolve => {
    resolveCancellation = resolve;
  });
  return {
    cancelled: false,
    preparedAudioSession: null,
    preparationCancelled: false,
    cancellation,
    cancel: () => {
      if (resolveCancellation) {
        resolveCancellation();
        resolveCancellation = undefined;
      }
    },
  };
};

/** 中文：把取消的 STT 启动统一映射为 AbortError。 */
export const createSttStartAbortError = (): DOMException =>
  new DOMException('STT start cancelled', 'AbortError');

/** 中文：让权限、采集和 Provider 启动都共享同一取消竞速边界。 */
export const waitForSttStartAttempt = async <T>(
  /** 中文：本次启动尝试，用于绑定取消通知。 */
  attempt: SttStartAttempt,
  /** 中文：待等待的权限、采集或 Provider 启动操作。 */
  operation: Promise<T>
): Promise<T> => {
  if (attempt.cancelled) {
    throw createSttStartAbortError();
  }
  return await Promise.race([
    operation,
    attempt.cancellation.then(() => {
      throw createSttStartAbortError();
    }),
  ]);
};

/** 中文：准备音频采集；保留用户点击手势触发 macOS 选择器的时序。 */
export const prepareSttAudioCapture = (
  /** 中文：本次请求冻结的公共音频采集会话。 */
  audioSession: AudioCaptureSession,
  /** 中文：本次请求冻结的来源、设备和音频格式。 */
  config: ReturnType<typeof resolveCaptureConfig>
): Promise<void> => {
  const prepare = (
    audioSession as AudioCaptureSession & {
      /** 中文：兼容测试替身或旧宿主未提供的可选准备能力。 */
      prepare?: (
        config: ReturnType<typeof resolveCaptureConfig>
      ) => Promise<void> | void;
    }
  ).prepare;
  if (typeof prepare !== 'function') {
    return Promise.resolve();
  }
  return Promise.resolve(prepare.call(audioSession, config));
};

/** 中文：释放尚未正式启动的音频采集准备，避免取消后遗留系统资源。 */
const cancelAudioCapturePreparation = async (
  /** 中文：需要释放预启动音频流的公共采集会话。 */
  audioSession: AudioCaptureSession
): Promise<void> => {
  const cancelPreparation = (
    audioSession as AudioCaptureSession & {
      /** 中文：兼容测试替身或旧宿主未提供的准备取消能力。 */
      cancelPreparation?: () => Promise<void> | void;
    }
  ).cancelPreparation;
  if (typeof cancelPreparation !== 'function') {
    return;
  }
  await cancelPreparation.call(audioSession);
};

/** 中文：取消启动尝试时只释放一次预启动采集资源。 */
export const cancelSttStartAttemptPreparation = async (
  /** 中文：需要释放预启动资源的 STT 启动尝试。 */
  attempt: SttStartAttempt
): Promise<void> => {
  const audioSession = attempt.preparedAudioSession;
  if (!audioSession || attempt.preparationCancelled) {
    return;
  }
  attempt.preparationCancelled = true;
  attempt.preparedAudioSession = null;
  await cancelAudioCapturePreparation(audioSession);
};
