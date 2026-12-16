import { join } from 'node:path';

import type {
  SherpaOnnxResolvedSessionResources,
  SherpaOnnxRuntimeEvent,
  SherpaOnnxRuntimePort,
  SherpaOnnxRuntimeSession,
} from 'shared/stt/sherpaOnnxRuntime';

/** 中文：sherpa-onnx 在线识别器的最小运行时方法集合。 */
type SherpaOnnxRecognizer = {
  /** 中文：为当前识别器创建一个独立的在线音频流。 */
  createStream: () => SherpaOnnxStream;
  /** 中文：判断当前流是否有模型可以解码的帧。 */
  isReady: (stream: SherpaOnnxStream) => boolean;
  /** 中文：消费当前流中已经就绪的模型帧。 */
  decode: (stream: SherpaOnnxStream) => void;
  /** 中文：读取当前流的累计文本快照。 */
  getResult: (stream: SherpaOnnxStream) => unknown;
  /** 中文：判断当前音频流是否已经达到一句话端点。 */
  isEndpoint: (stream: SherpaOnnxStream) => boolean;
  /** 中文：端点确认后重置流，开始识别下一句话。 */
  reset: (stream: SherpaOnnxStream) => void;
  /** 中文：释放在线识别器及其模型资源。 */
  free: () => void;
};

/** 中文：sherpa-onnx 在线音频流的最小运行时方法集合。 */
type SherpaOnnxStream = {
  /** 中文：输入一段采样率一致的 Float32 PCM。 */
  acceptWaveform: (sampleRate: number, samples: Float32Array) => void;
  /** 中文：标记当前流不再接收新的音频。 */
  inputFinished: () => void;
  /** 中文：释放当前在线音频流。 */
  free: () => void;
};

/** 中文：注入的 sherpa-onnx WASM/Node 模块最小接口。 */
export type SherpaOnnxRuntimeModule = Readonly<{
  /** 中文：按模型资源创建在线识别器。 */
  createOnlineRecognizer: (config: unknown) => SherpaOnnxRecognizer;
}>;

const readText = (result: unknown): string => {
  if (!result || typeof result !== 'object') {
    return '';
  }
  const text = (result as { text?: unknown }).text;
  return typeof text === 'string' ? text.trim() : '';
};

const drainReadyFrames = (
  /** 中文：当前模型识别器。 */
  recognizer: SherpaOnnxRecognizer,
  /** 中文：当前会话的在线音频流。 */
  stream: SherpaOnnxStream
): void => {
  while (recognizer.isReady(stream)) {
    recognizer.decode(stream);
  }
};

const createRecognizerConfig = (input: {
  /** 中文：随包中文模型目录。 */
  modelPath: string;
  /** 中文：公共音频输入采样率。 */
  sampleRate: number;
}): Record<string, unknown> => ({
  /** 中文：模型特征提取配置，和公共 STT 音频采样率保持一致。 */
  featConfig: {
    sampleRate: input.sampleRate,
    featureDim: 80,
  },
  /** 中文：首个模型使用 Zipformer transducer 文件组合。 */
  modelConfig: {
    transducer: {
      encoder: join(input.modelPath, 'encoder.int8.onnx'),
      decoder: join(input.modelPath, 'decoder.onnx'),
      joiner: join(input.modelPath, 'joiner.int8.onnx'),
    },
    paraformer: { encoder: '', decoder: '' },
    zipformer2Ctc: { model: '' },
    nemoCtc: { model: '' },
    toneCtc: { model: '' },
    tokens: join(input.modelPath, 'tokens.txt'),
    numThreads: 1,
    provider: 'cpu',
    debug: false,
    modelType: '',
    modelingUnit: 'cjkchar',
    bpeVocab: '',
  },
  /** 中文：连续识别使用贪心解码，避免引入额外语言模型资源。 */
  decodingMethod: 'greedy_search',
  /** 中文：沿用官方流式模型的端点静音规则。 */
  enableEndpoint: true,
  rule1MinTrailingSilence: 2.4,
  rule2MinTrailingSilence: 1.2,
  rule3MinUtteranceLength: 20,
});

/** 中文：创建一个使用随包中文模型的本地 sherpa-onnx 运行时。 */
export const createSherpaOnnxRuntime = (input: {
  /** 中文：sherpa-onnx 模块，生产由应用管理的 WASM 包提供。 */
  module: SherpaOnnxRuntimeModule;
}): SherpaOnnxRuntimePort => ({
  open: async ({
    /** 中文：已经由资源解析器校验的本地模型资源。 */
    resources,
    /** 中文：公共 STT 会话实际使用的采样率。 */
    sampleRate,
  }: {
    resources?: SherpaOnnxResolvedSessionResources;
    sampleRate: number;
    language?: string;
    sessionId?: string;
  }): Promise<SherpaOnnxRuntimeSession> => {
    if (!resources) {
      throw new Error('local_stt_resources_required_in_main_process');
    }
    const recognizer = input.module.createOnlineRecognizer(
      createRecognizerConfig({
        modelPath: resources.modelPath,
        sampleRate,
      })
    );
    const stream = recognizer.createStream();
    let closed = false;
    let finished = false;

    return {
      pushPcm: async (currentSampleRate, samples) => {
        if (closed || finished || samples.length === 0) {
          return [];
        }
        stream.acceptWaveform(currentSampleRate, samples);
        drainReadyFrames(recognizer, stream);
        const text = readText(recognizer.getResult(stream));
        const endpoint = recognizer.isEndpoint(stream);
        if (endpoint) {
          recognizer.reset(stream);
        }
        const phase = endpoint ? 'final' : 'partial';
        return text
          ? ([{ phase, text }] satisfies readonly SherpaOnnxRuntimeEvent[])
          : [];
      },
      finish: async () => {
        if (closed || finished) {
          return [];
        }
        finished = true;
        stream.inputFinished();
        drainReadyFrames(recognizer, stream);
        const text = readText(recognizer.getResult(stream));
        return text
          ? ([
              { phase: 'final', text },
            ] satisfies readonly SherpaOnnxRuntimeEvent[])
          : [];
      },
      close: async () => {
        if (closed) {
          return;
        }
        closed = true;
        stream.free();
        recognizer.free();
      },
    };
  },
});
