// 中文：从已有己方录音数据生成短暂的输入电平，停止时清理。
import { useEffect, useState } from 'react';
import {
  resolveSpeechActive,
  toLocalAudioLevel,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetry';

/** 中文：订阅己方 PCM 数据并返回取消订阅函数。 */
export type LocalAudioSubscription = (
  listener: (chunk: { data: Int16Array }) => void
) => () => void;

/** 中文：返回归一化电平和短暂保持的语音活动状态。 */
export function useLocalAudioInput(
  subscribe: LocalAudioSubscription | undefined,
  listening: boolean
) {
  const [level, setLevel] = useState(0);
  const [detected, setDetected] = useState(false);
  useEffect(() => {
    if (!listening || !subscribe) {
      setLevel(0);
      setDetected(false);
      return;
    }
    let levelTimer: ReturnType<typeof setTimeout> | undefined;
    let speechTimer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribe(chunk => {
      const nextLevel = toLocalAudioLevel(chunk.data);
      setLevel(nextLevel);
      if (resolveSpeechActive({ level: nextLevel })) {
        setDetected(true);
        if (speechTimer) clearTimeout(speechTimer);
        speechTimer = setTimeout(() => setDetected(false), 900);
      }
      if (levelTimer) clearTimeout(levelTimer);
      levelTimer = setTimeout(() => setLevel(0), 900);
    });
    return () => {
      if (levelTimer) clearTimeout(levelTimer);
      if (speechTimer) clearTimeout(speechTimer);
      unsubscribe();
    };
  }, [subscribe, listening]);
  return { level, detected };
}
