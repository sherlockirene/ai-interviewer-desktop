// 复用复习页题目朗读控件，状态仅用于视觉实验。
import { ReviewQuestionSpeechControls } from 'renderer/features/speech/ui/ReviewQuestionSpeechControls';
interface Props {
  reading: boolean;
  listening: boolean;
  autoRead: boolean;
  onAutoRead: (value: boolean) => void;
  onRead: () => void;
}
/** 题目朗读开关和重播操作。 */
export function MockQuestionControls({
  reading,
  listening,
  autoRead,
  onAutoRead,
  onRead,
}: Props) {
  return (
    <ReviewQuestionSpeechControls
      state={{
        status: reading ? 'playing' : 'idle',
        canPlay: !listening,
        blocked: listening,
        autoReadEnabled: autoRead,
        onAutoReadChange: onAutoRead,
        onPlay: async () => onRead(),
        onStop: onRead,
        onRegenerate: async () => {},
      }}
    />
  );
}
