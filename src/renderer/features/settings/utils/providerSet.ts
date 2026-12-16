/** 中文：比较两个设置目录集合是否包含相同成员，不依赖 Provider 或能力域。 */
export const isSameProviderSet = <T extends string>(
  /** 中文：当前设置中已经保存的 Provider 集合。 */
  left: readonly T[],
  /** 中文：本次目录同步计算出的 Provider 集合。 */
  right: readonly T[]
): boolean => {
  if (left.length !== right.length) {
    return false;
  }
  const leftSet = new Set(left);
  for (const item of right) {
    if (!leftSet.has(item)) {
      return false;
    }
  }
  return true;
};
