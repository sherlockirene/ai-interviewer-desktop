/** 中文：文字转音频的公共意图和产物，不携带厂商参数或业务题卡。 */
import type { AiCapabilityRoute } from 'shared/ai/capabilityRoute';

/** 中文：业务决定读什么，语言提示不代表厂商请求字段。 */
export type SpeechIntent = {
  /** 中文：需要转换为音频的业务文本。 */
  text: string;
  /** 中文：可选语言提示，由各 Provider 翻译为协议字段。 */
  language?: 'auto' | 'zh' | 'en';
};

/** 中文：有界的完整音频载荷；播放端管理对象 URL，重播不重新生成。 */
export type SpeechAudio = {
  /** 中文：完整音频字节，生命周期由共享播放端口管理。 */
  bytes: ArrayBuffer;
  /** 中文：当前首版只交付 WAV 音频。 */
  mimeType: 'audio/wav';
  /** 中文：Provider 可选返回的音频采样率。 */
  sampleRate?: number;
};

/** 中文：设置边界冻结的合成配置，执行期间不读取设置或重选来源。 */
export type TtsCapabilityRoute = AiCapabilityRoute & {
  /** 中文：固定为文本转语音能力域。 */
  domain: 'tts';
  /** 中文：已注册的合成服务标识。 */
  serviceId: string;
  /** 中文：设置选定并在本次请求中冻结的模型标识。 */
  model: string;
  /** 中文：设置选定并在本次请求中冻结的音色标识。 */
  voiceId: string;
  /** 中文：Provider 服务的基础地址，不包含短期音频地址。 */
  baseUrl: string;
};

/** 中文：调度信息独立于业务意图；交互优先，预取只占空闲资源。 */
export type TtsRequestPriority = 'interactive' | 'background';

/** 中文：窗口失效仅移除等待工作，普通停止仍可取消运行中的请求。 */
export type TtsCancelOptions = {
  /** 中文：只取消尚未开始的 Local 预取，不中断在途合成。 */
  queuedOnly?: boolean;
};

/** 中文：跨桥接请求只含可序列化数据；取消通过 requestKey 单独发送。 */
export type TtsSynthesisRequest = {
  /** 中文：设置边界冻结的来源、服务、模型、音色和凭据引用。 */
  route: TtsCapabilityRoute;
  /** 中文：业务层提供的待合成文本与可选语言提示。 */
  intent: SpeechIntent;
  /** 中文：用于取消、缓存和幂等关联的请求标识。 */
  requestKey: string;
  /** 中文：可选并发作用域，避免不同题卡请求互相覆盖。 */
  scopeKey?: string;
  /** 中文：交互请求或后台预取的调度优先级。 */
  priority?: TtsRequestPriority;
};
