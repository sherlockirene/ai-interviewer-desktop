export const normalizePendingQuestionText = (text: string): string =>
  text.replace(/[\s,，。.!?、；;:“”"']/g, '');

const getNormalizedOverlap = (base: string, next: string): number => {
  const limit = Math.min(base.length, next.length);
  for (let size = limit; size > 0; size -= 1) {
    if (base.slice(-size) === next.slice(0, size)) {
      return size;
    }
  }
  return 0;
};

const sliceByNormalizedPrefix = (text: string, count: number): number => {
  if (count <= 0) {
    return 0;
  }
  let matched = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (!char || /[\s,，。.!?、；;:“”"']/.test(char)) {
      continue;
    }
    matched += 1;
    if (matched >= count) {
      return index + 1;
    }
  }
  return text.length;
};

export const resolvePendingQuestionDelta = (
  baseText: string | null,
  nextText: string
): string => {
  const normalizedNext = normalizePendingQuestionText(nextText);
  if (!normalizedNext) {
    return '';
  }
  if (!baseText) {
    return nextText;
  }
  const normalizedBase = normalizePendingQuestionText(baseText);
  if (normalizedBase.includes(normalizedNext)) {
    return '';
  }
  if (baseText.endsWith(nextText)) {
    return '';
  }
  // When next starts with base (cumulative replay), extract the suffix
  if (normalizedNext.startsWith(normalizedBase)) {
    const prefixLen = normalizedBase.length;
    const skipIndex = sliceByNormalizedPrefix(nextText, prefixLen);
    return nextText
      .slice(skipIndex)
      .replace(/^[\s,，。.!?、；;:"""']+/g, '')
      .trimStart();
  }
  const overlap = getNormalizedOverlap(normalizedBase, normalizedNext);
  if (overlap >= nextText.length) {
    return '';
  }
  if (overlap > 0) {
    const skipIndex = sliceByNormalizedPrefix(nextText, overlap);
    return nextText
      .slice(skipIndex)
      .replace(/^[\s,，。.!?、；;:“”"']+/g, '')
      .trimStart();
  }
  return nextText;
};

export const mergePendingQuestionWithFinalText = (
  currentQuestion: string,
  committedText: string
): string => {
  const base = currentQuestion.trim();
  const next = committedText.trim();
  if (!next) {
    return base;
  }
  const delta = resolvePendingQuestionDelta(base || null, next);
  if (!delta) {
    return base;
  }
  return base ? `${base}, ${delta}` : delta;
};

export const mergeQuestionForAiRequest = (input: {
  currentQuestion: string;
  committedText: string;
  source?: 'stt' | 'user';
}): string => {
  const base = input.currentQuestion.trim();
  const next = input.committedText.trim();
  if (!next) {
    return base;
  }
  if (input.source === 'stt') {
    return mergePendingQuestionWithFinalText(base, next);
  }
  if (!base) {
    return next;
  }
  if (base.includes(next) || base.endsWith(next)) {
    return base;
  }
  return `${base}, ${next}`;
};
