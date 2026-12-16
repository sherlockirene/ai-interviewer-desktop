// 复习页向语音操作区传递自动作答偏好及当前朗读状态。
import { createContext } from 'react';

export const PracticeAutoAnswerContext = createContext<{
  enabled: boolean;
  setEnabled: (value: boolean) => void;
  reading: boolean;
} | null>(null);
