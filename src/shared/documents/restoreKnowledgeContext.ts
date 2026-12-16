/** 中文：依据原页的精确范围恢复可验证的指代前文或相邻表格。 */
export const restoreKnowledgeContext = (input: {
  pageText: string; sourceStart: number; sourceEnd: number;
  content: string; contentKind?: string;
}): string | null => {
  const { pageText, sourceStart, sourceEnd, content, contentKind } = input;
  if (contentKind !== 'prose' || !Number.isSafeInteger(sourceStart) || !Number.isSafeInteger(sourceEnd) || sourceStart < 0 || sourceEnd <= sourceStart || sourceEnd > pageText.length) return null;
  const raw = pageText.slice(sourceStart, sourceEnd);
  const prefix = content.startsWith('章节：') ? content.slice(0, content.indexOf('\n') + 1) : '';
  if ((prefix + raw).trim() !== content.trim()) return null;
  if (/^(?:后者|前者)/.test(raw.trimStart())) {
    const lineStart = pageText.lastIndexOf('\n', sourceStart - 1) + 1;
    const preceding = pageText.slice(lineStart, sourceStart);
    if (!preceding || preceding.length > 500 || !/[。！？.!?]\s*$/.test(preceding)) return null;
    return prefix + preceding + raw;
  }
  if (/[：:]\s*$/.test(raw)) {
    const match = pageText.slice(sourceEnd, sourceEnd + 1600).match(/^(\s*\n\s*\n)(\|[^\n]+\|\s*\n\|[\s:|\-]+\|\s*\n(?:\|[^\n]+\|(?:\n|$))+)/);
    if (!match || match[0].length > 1500) return null;
    return prefix + raw + match[0].trimEnd();
  }
  return null;
};
