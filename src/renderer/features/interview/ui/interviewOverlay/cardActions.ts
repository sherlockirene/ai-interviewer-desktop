// Helpers for replay card menu actions.
export type ReplayCardCopyAnswer = {
  summary?: string | null;
  keyPoints?: string[] | null;
  explanation?: string | null;
};

const normalizeText = (value?: string | null): string => value?.trim() ?? '';

export const buildReplayCardCopyText = (input: {
  questionText: string;
  answer?: ReplayCardCopyAnswer | null;
}): string => {
  const summary = normalizeText(input.answer?.summary);
  const keyPoints =
    input.answer?.keyPoints
      ?.map(point => point.trim())
      .filter(point => point.length > 0) ?? [];
  const explanation = normalizeText(input.answer?.explanation);

  if (!summary && keyPoints.length === 0 && !explanation) {
    return `问题：\n${input.questionText.trim()}\n\n答案：\n（暂无答案）`;
  }

  const sections = [
    '问题：',
    input.questionText.trim(),
    '',
    '答案：',
    summary,
  ];

  if (keyPoints.length > 0) {
    sections.push('', '要点：', ...keyPoints.map(point => `- ${point}`));
  }

  if (explanation) {
    sections.push('', '解释：', explanation);
  }

  return sections.join('\n');
};
