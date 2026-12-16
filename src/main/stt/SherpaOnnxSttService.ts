import type {
  SherpaOnnxResolvedSessionResources,
  SherpaOnnxRuntimeEvent,
  SherpaOnnxRuntimePort,
  SherpaOnnxRuntimeSession,
} from 'shared/stt/sherpaOnnxRuntime';

/** 中文：主进程本地模型会话的启动参数。 */
export type SherpaOnnxSttStartInput = Readonly<{
  /** 中文：当前公共 STT 会话唯一身份。 */
  sessionId: string;
  /** 中文：公共采集链使用的采样率。 */
  sampleRate: number;
  /** 中文：可选的语言配置快照。 */
  language?: string;
}>;

/** 中文：主进程接收的一段本地模型 PCM 输入。 */
export type SherpaOnnxSttAudioInput = Readonly<{
  /** 中文：音频所属的公共 STT 会话唯一身份。 */
  sessionId: string;
  /** 中文：该 PCM 片段的采样率。 */
  sampleRate: number;
  /** 中文：已经由 Preload Adapter 转换的 Float32 PCM 样本。 */
  samples: Float32Array;
}>;

/** 中文：本地模型主进程服务的装配依赖。 */
export type SherpaOnnxSttServiceOptions = Readonly<{
  /** 中文：启动会话时解析并校验随包资源。 */
  resolveResources: () => SherpaOnnxResolvedSessionResources;
  /** 中文：创建本地模型识别流的运行时。 */
  runtime: SherpaOnnxRuntimePort;
}>;

/** 中文：主进程本地模型服务的生命周期端口。 */
export type SherpaOnnxSttService = Readonly<{
  /** 中文：创建一个按 sessionId 隔离的模型识别会话。 */
  start: (input: SherpaOnnxSttStartInput) => Promise<void>;
  /** 中文：把公共 Adapter 的 PCM 发送给对应模型会话。 */
  sendAudio: (input: SherpaOnnxSttAudioInput) => Promise<readonly SherpaOnnxRuntimeEvent[]>;
  /** 中文：完成指定模型会话并释放其资源。 */
  finish: (sessionId: string) => Promise<readonly SherpaOnnxRuntimeEvent[]>;
  /** 中文：取消并释放指定模型会话。 */
  close: (sessionId: string) => Promise<void>;
  /** 中文：应用退出时释放所有本地模型会话。 */
  shutdown: () => Promise<void>;
}>;

const notRunningError = () => ({
  code: 'conflict' as const,
  reason: 'stt_not_running' as const,
});

/** 中文：创建主进程本地模型会话服务；不处理设置选择和业务页面状态。 */
export const createSherpaOnnxSttService = (
  /** 中文：随包资源和模型运行时依赖。 */
  options: SherpaOnnxSttServiceOptions
): SherpaOnnxSttService => {
  const sessions = new Map<string, SherpaOnnxRuntimeSession>();

  const close = async (sessionId: string): Promise<void> => {
    const session = sessions.get(sessionId);
    if (!session) {
      return;
    }
    sessions.delete(sessionId);
    await session.close();
  };

  const finish = async (
    /** 中文：需要完成的公共 STT 会话唯一身份。 */
    sessionId: string
  ): Promise<readonly SherpaOnnxRuntimeEvent[]> => {
    const session = sessions.get(sessionId);
    if (!session) {
      throw notRunningError();
    }
    try {
      return await session.finish();
    } finally {
      await close(sessionId);
    }
  };

  return {
    start: async input => {
      if (sessions.has(input.sessionId)) {
        return;
      }
      const session = await options.runtime.open({
        /** 中文：本次会话使用已校验的本地模型资源。 */
        resources: options.resolveResources(),
        /** 中文：沿用公共采集链的采样率。 */
        sampleRate: input.sampleRate,
        /** 中文：透传启动时冻结的语言配置。 */
        ...(input.language ? { language: input.language } : {}),
        /** 中文：运行时用该身份隔离并发会话。 */
        sessionId: input.sessionId,
      });
      sessions.set(input.sessionId, session);
    },
    sendAudio: async input => {
      const session = sessions.get(input.sessionId);
      if (!session) {
        throw notRunningError();
      }
      try {
        return await session.pushPcm(input.sampleRate, input.samples);
      } catch (error) {
        await close(input.sessionId).catch(() => undefined);
        throw error;
      }
    },
    finish,
    close,
    shutdown: async () => {
      const sessionIds = [...sessions.keys()];
      for (const sessionId of sessionIds) {
        await close(sessionId).catch(() => undefined);
      }
    },
  };
};
