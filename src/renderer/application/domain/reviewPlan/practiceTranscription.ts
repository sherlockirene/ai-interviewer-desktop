// 统一复习 Attempt 中机器转写与可编辑回答正文的同步规则。
import type { PracticeAttempt } from 'shared/review-plan/types';

/** 在回答中定位一段边界完整的机器转写。 */
const findTextBlock = (
  /** 当前可编辑回答正文。 */ answerText: string,
  /** 需要定位的机器转写。 */ transcriptionText: string
): { start: number; end: number } | undefined => {
  if (!transcriptionText) return undefined;
  if (answerText === transcriptionText) {
    return { start: 0, end: answerText.length };
  }
  if (answerText.startsWith(`${transcriptionText}\n`)) {
    return { start: 0, end: transcriptionText.length };
  }
  if (answerText.endsWith(`\n${transcriptionText}`)) {
    return {
      start: answerText.length - transcriptionText.length,
      end: answerText.length,
    };
  }
  const surrounded = `\n${transcriptionText}\n`;
  const surroundedIndex = answerText.indexOf(surrounded);
  if (surroundedIndex < 0) return undefined;
  return {
    start: surroundedIndex + 1,
    end: surroundedIndex + 1 + transcriptionText.length,
  };
};

/** 把识别文字安全地写入正文，避免重复并保留可识别的原位置。 */
export const mergePracticeTranscriptionText = (input: {
  /** 当前用户可编辑的回答正文。 */
  answerText?: string;
  /** 本次识别成功得到的新文字。 */
  nextText: string;
  /** 重新识别前绑定中保存的旧文字。 */
  previousText?: string;
}): string => {
  const answerText = input.answerText?.trim() ?? '';
  const nextText = input.nextText.trim();
  const previousText = input.previousText?.trim() ?? '';
  if (!nextText) return answerText;
  if (findTextBlock(answerText, nextText)) return answerText;
  const previousBlock = findTextBlock(answerText, previousText);
  if (previousBlock) {
    return [
      answerText.slice(0, previousBlock.start),
      nextText,
      answerText.slice(previousBlock.end),
    ].join('');
  }
  return [answerText, nextText].filter(Boolean).join('\n');
};

/** 把一个片段的新转写与正文作为同一次 Attempt 更新。 */
export const applyPracticeSegmentTranscription = (
  /** 当前唯一可写的复习 Attempt。 */ attempt: PracticeAttempt,
  input: {
    /** 本次识别对应的音频片段。 */
    segmentId: string;
    /** 本次识别成功得到的文字。 */
    text: string;
    /** 本次文字确认进入正文的时间。 */
    appliedAt: number;
  }
): PracticeAttempt => {
  const binding = attempt.audioBindings.find(
    item => item.segmentId === input.segmentId
  );
  if (!binding) return attempt;
  const answerText = mergePracticeTranscriptionText({
    answerText: attempt.answerText,
    nextText: input.text,
    previousText: binding.transcriptionText,
  });
  return {
    ...attempt,
    answerText,
    audioBindings: attempt.audioBindings.map(item =>
      item.segmentId === input.segmentId
        ? {
            ...item,
            transcriptionText: input.text.trim(),
            transcriptionAppliedAt: input.text.trim()
              ? input.appliedAt
              : item.transcriptionAppliedAt,
            transcriptionErrorCode: undefined,
          }
        : item
    ),
  };
};
