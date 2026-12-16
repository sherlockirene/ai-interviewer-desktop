// Renderer 内朗读音频焦点：在新朗读或录音开始前同步停止旧朗读。
const stops = new Set<() => void>();

/** 由场景拥有者注册取消入口；离页注销，不持有音频或业务数据。 */
export const registerQuestionSpeechStop = (stop: () => void): (() => void) => {
  stops.add(stop);
  return () => {
    stops.delete(stop);
  };
};

/** 停止媒体和在途合成；单个清理失败不能阻断录音启动或其他释放。 */
export const stopQuestionSpeech = (): void => {
  for (const stop of [...stops]) {
    try {
      stop();
    } catch {
      /* 清理失败不改变录音业务状态。 */
    }
  }
};
