// 中文：识别不含知识正文的独立来源提示和链接，供分块阶段保守排除。

/** 中文：只排除整段由明确的来源提示或独立链接组成的文本。 */
export const isReferenceOnlyText = (
  /** 中文：文档解析器产生的原始段落，不包含章节前缀。 */
  text: string
): boolean => {
  const lines = text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return false;
  return lines.every(line => {
    const item = line.replace(/^[-*+]\s+/, '').trim();
    return (
      /^(?:相关原文|参考资料|原文链接|来源链接|source|references?)\s*[:：]\s*$/i.test(
        item
      ) ||
      /^https?:\/\/\S+$/i.test(item) ||
      /^<https?:\/\/[^\s>]+>$/i.test(item) ||
      /^\[[^\]\n]+\]\([^\s)]+\)\s*$/.test(item)
    );
  });
};
