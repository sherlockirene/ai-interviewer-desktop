// Question formatting helpers for InterviewApplicationService.
export type QuestionFormatStrategy = 'basic' | 'structured';

export const formatQuestion = (
  text: string,
  strategy: QuestionFormatStrategy
): string => {
  const trimmed = text.trim();
  if (!trimmed) {
    return '';
  }
  switch (strategy) {
    case 'basic':
      return basicFormatQuestion(trimmed);
    case 'structured':
      // Placeholder: keep behavior stable until structured cleanup lands.
      return basicFormatQuestion(trimmed);
    default: {
      const exhaustiveCheck: never = strategy;
      void exhaustiveCheck;
      return trimmed;
    }
  }
};

const basicFormatQuestion = (text: string): string => {
  const normalized = text
    .replace(/[，]/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/,+/g, ',')
    .trim();
  const segments = normalized
    .split(',')
    .map(segment => segment.trim())
    .filter(Boolean);
  const deduped = dedupeAdjacentSegments(segments);
  const merged = mergeShortSegments(deduped, 4);
  return merged.join(', ');
};

const dedupeAdjacentSegments = (segments: string[]): string[] => {
  const result: string[] = [];
  for (const segment of segments) {
    const last = result[result.length - 1];
    if (!last) {
      result.push(segment);
      continue;
    }
    if (last === segment) {
      continue;
    }
    if (last.startsWith(segment) || segment.startsWith(last)) {
      result[result.length - 1] =
        last.length >= segment.length ? last : segment;
      continue;
    }
    result.push(segment);
  }
  return result;
};

const mergeShortSegments = (
  segments: string[],
  minLength: number
): string[] => {
  const result: string[] = [];
  for (const segment of segments) {
    if (!result.length) {
      result.push(segment);
      continue;
    }
    if (segment.length >= minLength) {
      result.push(segment);
      continue;
    }
    const last = result[result.length - 1];
    const shouldMerge = /[A-Za-z0-9]/.test(last) && /[A-Za-z0-9]/.test(segment);
    if (!shouldMerge) {
      result.push(segment);
      continue;
    }
    const needsSpace =
      /[A-Za-z0-9]$/.test(last) && /^[A-Za-z0-9]/.test(segment);
    result[result.length - 1] = needsSpace
      ? `${last} ${segment}`
      : `${last}${segment}`;
  }
  return result;
};
