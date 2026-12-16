// macOS Speech 原生分段事件的跨进程稳定契约。
import type { AppError } from 'shared/appError';
import type { SttSessionEventContext, SttListenConfig } from './types';

/** macOS 原生识别事件；关联字段用于跨层回放、诊断和幂等提交。 */
export type MacosNativeTranscriptEvent = {
  sessionId: string;
  segmentId: number;
  revision: number;
  kind: 'partial' | 'final';
  text: string;
};

/** 中文：macOS 原生事件与公共 STT 会话身份的跨进程封装。 */
export type MacosNativeTranscriptEnvelope = Readonly<{
  /** 中文：Apple Speech 产生的原生分段事件。 */
  event: MacosNativeTranscriptEvent;
  /** 中文：设置路由冻结后分配的公共会话身份。 */
  context: SttSessionEventContext;
}>;

/** 中文：启动 macOS 原生识别所需的配置和公共会话身份。 */
export type MacosSttStartInput = Readonly<{
  /** 中文：原生 Speech 需要的语言、设备和热更新配置。 */
  config?: SttListenConfig;
  /** 中文：启动后所有原生事件必须携带的公共会话身份。 */
  context: MacosNativeTranscriptEnvelope['context'];
}>;

/** 中文：macOS 原生错误与公共 STT 会话身份的跨进程封装。 */
export type MacosNativeErrorEnvelope = Readonly<{
  /** 中文：已经归一化的原生 Speech 错误。 */
  error: AppError;
  /** 中文：错误所属的公共 STT 会话身份。 */
  context: MacosNativeTranscriptEnvelope['context'];
}>;
