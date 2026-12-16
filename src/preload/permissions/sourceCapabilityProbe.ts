// Preload-side probes for capabilities that cannot be trusted from OS status alone.

import type { SourceCapabilityErrorCode } from 'shared/permissions/authorizationContract';
import {
  getScreenCaptureStream,
  getSystemAudioStream,
} from '../audio/audioStreamSources';

/** 中文：需要验证的来源能力；screen_capture 供 OCR 复用同一权限观察。 */
export type SourceCapabilityProbeSource = 'system_audio' | 'screen_capture';

/** 中文：来源能力探针可识别的失败原因。 */
export type SourceCapabilityProbeErrorCode = 'none' | SourceCapabilityErrorCode;

/** 中文：macOS 首次显示媒体初始化可能超过短交互任务时限。 */
export const DEFAULT_SOURCE_CAPABILITY_PROBE_TIMEOUT_MS = 5000;

/** 中文：一次短生命周期来源能力探针的统一结果。 */
export type SourceCapabilityProbeResult = Readonly<{
  /** 中文：本次实际验证的来源能力。 */
  source: SourceCapabilityProbeSource;
  /** 中文：来源是否已经被实际采集能力证明可用。 */
  ok: boolean;
  /** 中文：结果由主动探针产生，而不是由 Provider 或业务推断。 */
  evidence: 'active_probe';
  /** 中文：稳定的探针失败分类；成功时为 none。 */
  errorCode: SourceCapabilityProbeErrorCode;
  /** 中文：供日志和用户提示使用的底层错误信息。 */
  errorMessage?: string;
  /** 中文：本次探针完成时间。 */
  checkedAt: number;
}>;

/** 中文：探针依赖，允许测试替换真实系统音频和屏幕采集。 */
export type SourceCapabilityProbeDependencies = {
  /** 中文：打开一个临时系统音频流；探针结束后一定释放轨道。 */
  openSystemAudio?: () => Promise<MediaStream>;
  /** 中文：打开一次非交互屏幕来源验证；不得启动 OCR 或业务流程。 */
  openScreenCapture?: () => Promise<void>;
  /** 中文：探针超时时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：可替换的当前时间函数，供测试固定时间。 */
  now?: () => number;
};

/** 中文：对临时音频流做幂等释放，兼容底层采集已提前结束。 */
const releaseAudioStream = (stream: MediaStream): void => {
  for (const track of stream.getTracks()) {
    track.stop();
  }
};

/** 中文：判断一个错误是否为探针超时，避免依赖错误文案。 */
const isProbeTimeout = (error: unknown): boolean =>
  error instanceof Error && error.name === 'SourceCapabilityProbeTimeout';

/** 中文：把未知异常转换为稳定、可诊断的错误信息。 */
const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** 中文：创建默认的非交互屏幕来源能力验证。 */
const openDefaultScreenCapture = async (): Promise<void> => {
  // 中文：探针与系统音频真实采集共用显示媒体入口，验证实际可建立的屏幕流。
  const stream = await getScreenCaptureStream();
  try {
    // 中文：探针只验证能力，不把临时屏幕流交给 OCR 或业务层。
  } finally {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
};

/** 中文：创建来源能力探针；只验证底层采集，不创建识别会话。 */
export const createSourceCapabilityProbe = (
  /** 中文：真实采集依赖或测试替身。 */
  dependencies: SourceCapabilityProbeDependencies = {}
) => {
  const openSystemAudio = dependencies.openSystemAudio ?? getSystemAudioStream;
  const openScreenCapture =
    dependencies.openScreenCapture ?? openDefaultScreenCapture;
  const timeoutMs = Math.max(
    1,
    dependencies.timeoutMs ?? DEFAULT_SOURCE_CAPABILITY_PROBE_TIMEOUT_MS
  );
  const now = dependencies.now ?? Date.now;

  const probeSystemAudio = async (): Promise<SourceCapabilityProbeResult> => {
    let stream: MediaStream | undefined;
    let timedOut = false;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const streamPromise = openSystemAudio();
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        const timeoutError = new Error('source_capability_probe_timeout');
        timeoutError.name = 'SourceCapabilityProbeTimeout';
        reject(timeoutError);
      }, timeoutMs);
    });

    try {
      stream = await Promise.race([streamPromise, timeoutPromise]);
      if (stream.getAudioTracks().length === 0) {
        return {
          source: 'system_audio',
          ok: false,
          evidence: 'active_probe',
          errorCode: 'no_audio_track',
          errorMessage: 'system_audio_no_track',
          checkedAt: now(),
        };
      }
      return {
        source: 'system_audio',
        ok: true,
        evidence: 'active_probe',
        errorCode: 'none',
        checkedAt: now(),
      };
    } catch (error) {
      return {
        source: 'system_audio',
        ok: false,
        evidence: 'active_probe',
        errorCode: isProbeTimeout(error) ? 'probe_timeout' : 'probe_failed',
        errorMessage: getErrorMessage(error),
        checkedAt: now(),
      };
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
      if (stream) {
        releaseAudioStream(stream);
      }
      if (timedOut) {
        // 中文：底层 Promise 可能在超时后才返回，迟到的流也必须释放。
        void streamPromise.then(releaseAudioStream, () => undefined);
      }
    }
  };

  const probeScreenCapture = async (): Promise<SourceCapabilityProbeResult> => {
    let timedOut = false;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const capturePromise = openScreenCapture();
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        const timeoutError = new Error('source_capability_probe_timeout');
        timeoutError.name = 'SourceCapabilityProbeTimeout';
        reject(timeoutError);
      }, timeoutMs);
    });

    try {
      await Promise.race([capturePromise, timeoutPromise]);
      return {
        source: 'screen_capture',
        ok: true,
        evidence: 'active_probe',
        errorCode: 'none',
        checkedAt: now(),
      };
    } catch (error) {
      return {
        source: 'screen_capture',
        ok: false,
        evidence: 'active_probe',
        errorCode: isProbeTimeout(error) ? 'probe_timeout' : 'probe_failed',
        errorMessage: getErrorMessage(error),
        checkedAt: now(),
      };
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
      if (timedOut) {
        // 中文：非交互探针若迟到完成，Promise 本身无资源时也必须消费其结果。
        void capturePromise.then(
          () => undefined,
          () => undefined
        );
      }
    }
  };

  return {
    /** 中文：验证系统音频是否真的能建立可用音频轨道。 */
    probe: async (
      /** 中文：本次要验证的系统音频或屏幕来源。 */
      input: { source: SourceCapabilityProbeSource }
    ): Promise<SourceCapabilityProbeResult> =>
      input.source === 'system_audio'
        ? probeSystemAudio()
        : probeScreenCapture(),
  };
};

export type SourceCapabilityProbe = ReturnType<
  typeof createSourceCapabilityProbe
>;
