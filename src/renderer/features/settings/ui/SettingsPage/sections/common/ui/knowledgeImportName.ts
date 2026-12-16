// 中文：两个知识文件入口共用名称回退，保留用户输入并去掉文件扩展名。
export const resolveKnowledgeImportName = (
  name: string,
  fileName: string
): string => {
  const chosen = name.trim();
  if (chosen) return chosen;
  const original = fileName.trim();
  const stem = original.replace(/\.[^.]+$/, '').trim();
  return stem || original || 'document';
};
