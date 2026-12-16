import { useEffect, useRef } from 'react';
import { createAutomaticQuestionSession } from 'renderer/application/flows/stt/automaticQuestionSession';

/** 中文：面试主屏自动提问会话的启动条件及业务提交入口。 */
export type AutomaticQuestionCaptureSessionOptions = {
  /** 中文：用户是否启用了自动提问。 */
  enabled: boolean;
  /** 中文：语音停止后触发定稿的独立静音阈值。 */
  silenceMs: number;
  /** 中文：STT 是否正在采集对方音频。 */
  capturing: boolean;
  /** 中文：本次冻结 STT 会话的识别模式。 */
  sessionMode?: string;
  /** 中文：连续识别路线能否确认当前轮次并继续收音。 */
  canFinalizeCurrentTurn: boolean;
  /** 中文：只在面试者模式下自动创建问题。 */
  interviewMode: string;
  /** 中文：存在待恢复失败轮次时暂停新的自动提问。 */
  hasFailedSubmission: boolean;
  /** 中文：按会话与 STT 身份识别不支持通知的去重范围。 */
  sessionKey: string;
  /** 中文：订阅音频活动，返回解绑函数。 */
  subscribe: (listener: (speech: boolean) => void) => () => void;
  /** 中文：候选问题达到静音阈值后的提交业务。 */
  submit: () => Promise<boolean>;
  /** 中文：当前路线不能安全收尾时通知消息中心。 */
  onUnsupported: () => void;
};

/** 中文：仅在当前 STT 路线能形成可靠轮次边界时启动自动提问。 */
export const useAutomaticQuestionCaptureSession = (
  options: AutomaticQuestionCaptureSessionOptions
): void => {
  const latestOptionsRef = useRef(options);
  latestOptionsRef.current = options;
  const notifiedUnsupportedSessionRef = useRef<string | null>(null);

  useEffect(() => {
    const {
      enabled,
      silenceMs,
      capturing,
      sessionMode,
      canFinalizeCurrentTurn,
      interviewMode,
      hasFailedSubmission,
      sessionKey,
      subscribe,
    } = options;

    if (
      !enabled ||
      !capturing ||
      !sessionMode ||
      interviewMode !== 'interviewee' ||
      hasFailedSubmission
    ) {
      if (!enabled || !capturing || !sessionMode) {
        notifiedUnsupportedSessionRef.current = null;
      }
      return;
    }

    const supportsAutomaticTurn =
      sessionMode === 'sentence_window_commit' ||
      (sessionMode === 'continuous_stream' && canFinalizeCurrentTurn);
    if (!supportsAutomaticTurn) {
      if (notifiedUnsupportedSessionRef.current !== sessionKey) {
        notifiedUnsupportedSessionRef.current = sessionKey;
        latestOptionsRef.current.onUnsupported();
      }
      return;
    }

    notifiedUnsupportedSessionRef.current = null;
    const session = createAutomaticQuestionSession({
      silenceMs,
      now: () => Date.now(),
      subscribe,
      submit: () => latestOptionsRef.current.submit(),
    });
    session.start();
    return () => session.stop();
  }, [
    options.enabled,
    options.silenceMs,
    options.capturing,
    options.sessionMode,
    options.canFinalizeCurrentTurn,
    options.interviewMode,
    options.hasFailedSubmission,
    options.sessionKey,
    options.subscribe,
  ]);
};
