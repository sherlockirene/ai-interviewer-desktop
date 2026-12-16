/** 中文：Local TTS 桥接只传递意图和稳定请求身份，不接受任意模型路径。 */
import type { SpeechAudio, SpeechIntent, TtsRequestPriority } from './types';
export const TTS_IPC_CHANNELS = {
  synthesize: 'tts:local:synthesize',
  cancel: 'tts:local:cancel',
  status: 'tts:local:status',
} as const;
export type LocalTtsInput = {
  requestKey: string;
  intent: SpeechIntent;
  voiceId: string;
  priority?: TtsRequestPriority;
};
export type LocalTtsWorkerRequest = LocalTtsInput & {
  resourcesRoot: string /** 中文：仅主进程提供的签名运行库路径。 */;
  runtimeRoot?: string;
};
export type LocalTtsWorkerResponse = { requestKey: string } & (
  | { ok: true; audio: SpeechAudio }
  | { ok: false; reason: string }
);
/** 中文：服务级资源探测结果，版本缺失时不可用于正式路由。 */
export type LocalTtsStatus = {
  /** 中文：资源与运行库均可用。 */
  ready: boolean;
  /** 中文：实际探测的独立资源版本。 */
  resourceVersion?: string;
  /** 中文：不可用时的稳定原因。 */
  reason?: string;
};
/** 中文：仅传稳定服务身份，不允许 Renderer 指定磁盘路径。 */
export type LocalTtsQuery = {
  /** 中文：资源所属 Provider。 */
  providerId: string;
  /** 中文：需要探测的服务。 */
  serviceId: string;
};
/** 中文：每个服务拥有独立资源状态。 */
export type LocalTtsStatusByService = Readonly<Record<string, LocalTtsStatus>>;
