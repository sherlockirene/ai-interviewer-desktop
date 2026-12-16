import type {
  AiStreamPhase,
  AnswerViewModel,
} from '../../types/InterviewApplicationTypes';

export const hasMeaningfulAnswer = (
  answer: { summary: string; keyPoints: string[]; explanation?: string; reasoning?: string } | undefined
): boolean => {
  if (!answer) {
    return false;
  }
  if (answer.summary.trim().length > 0) {
    return true;
  }
  if (answer.explanation && answer.explanation.trim().length > 0) {
    return true;
  }
  if (answer.reasoning && answer.reasoning.trim().length > 0) {
    return true;
  }
  for (const point of answer.keyPoints) {
    if (point.trim().length > 0) {
      return true;
    }
  }
  return false;
};

export const normalizePartialAnswer = (
  answer: AnswerViewModel
): AnswerViewModel => ({
  summary: answer.summary.trim(),
  keyPoints: answer.keyPoints
    .map(point => point.trim())
    .filter(point => point.length > 0),
  explanation: answer.explanation.trim(),
  ...(answer.reasoning && answer.reasoning.trim().length > 0
    ? { reasoning: answer.reasoning.trim() }
    : {}),
});

export const formatAnswerText = (answer: AnswerViewModel): string => {
  const lines: string[] = [];
  if (answer.summary.trim().length > 0) {
    lines.push(answer.summary);
  }
  for (const point of answer.keyPoints) {
    if (point.trim().length > 0) {
      lines.push(point);
    }
  }
  const explanation =
    typeof answer.explanation === 'string' ? answer.explanation : '';
  if (explanation.trim().length > 0) {
    lines.push(explanation);
  }
  return lines.join('\n');
};

export const resolveAnswerStatusFromStreamPhase = (
  phase: AiStreamPhase | undefined
): 'partial' | undefined => {
  if (phase === 'cancelled_partial') {
    return 'partial';
  }
  return undefined;
};
