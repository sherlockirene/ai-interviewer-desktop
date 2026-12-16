/** 中文：sherpa-onnx 运行时产生的单个归一化文本事件。 */
export type SherpaOnnxRuntimeEvent = Readonly<{
  /** 中文：当前是累计临时结果还是已经确认的最终结果。 */
  phase: 'partial' | 'final';
  /** 中文：模型返回的累计文本；空文本不进入公共事件链。 */
  text: string;
}>;

/** 中文：本地模型运行时与 Provider Adapter 之间的单个识别会话端口。 */
export type SherpaOnnxRuntimeSession = Readonly<{
  /** 中文：向模型输入一个采样率一致的 Float32 PCM 片段。 */
  pushPcm: (
    /** 中文：当前 PCM 片段的采样率。 */
    sampleRate: number,
    /** 中文：归一化到 [-1, 1] 的单声道 Float32 PCM 样本。 */
    samples: Float32Array
  ) => Promise<readonly SherpaOnnxRuntimeEvent[]>;
  /** 中文：结束当前识别会话并返回模型已确认的最终文本。 */
  finish: () => Promise<readonly SherpaOnnxRuntimeEvent[]>;
  /** 中文：释放模型流、识别器和运行时资源。 */
  close: () => Promise<void>;
}>;

/** 中文：已经通过资源校验、可交给运行时加载的本地模型路径集合。 */
export type SherpaOnnxResolvedSessionResources = Readonly<{
  /** 中文：应用管理的 local-stt 资源根目录。 */
  resourcesRoot: string;
  /** 中文：本地运行时入口绝对路径。 */
  runtimePath: string;
  /** 中文：模型目录绝对路径。 */
  modelPath: string;
}>;

/** 中文：主进程模型运行时与 Preload Adapter 共用的最小端口。 */
export type SherpaOnnxRuntimePort = Readonly<{
  /** 中文：为一次冻结 STT 会话创建独立的模型识别流。 */
  open: (input: {
    /** 中文：主进程运行时已经校验的模型和运行时路径；IPC Adapter 不传入。 */
    resources?: SherpaOnnxResolvedSessionResources;
    /** 中文：本次识别使用的采样率。 */
    sampleRate: number;
    /** 中文：可选的语言配置快照。 */
    language?: string;
    /** 中文：当前公共 STT 会话唯一身份。 */
    sessionId?: string;
  }) => Promise<SherpaOnnxRuntimeSession>;
}>;
