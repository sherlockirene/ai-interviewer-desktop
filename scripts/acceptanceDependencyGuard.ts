// 中文：从验收入口递归检查本地依赖，阻断间接混入的实验、原型和普通 Story。
export { inspectAcceptanceSource } from './acceptanceSourceInspection';
export { readProductionAcceptanceEntries } from './acceptanceProductionEntries';
export { checkAcceptanceEntryCoverage } from './acceptanceEntryCoverage';
/** 中文：读取与解析由调用方提供，便于对真实图和最小回归图使用同一门禁。 */
export function checkAcceptanceDependencies(
  /** 中文：显式允许的验收入口集合。 */ entries: readonly string[],
  /** 中文：读取一个本地模块的依赖标识。 */ readImports: (
    path: string
  ) => string[],
  /** 中文：将依赖标识解析为本地文件，外部包返回 undefined。 */ resolveImport: (
    specifier: string,
    from: string
  ) => string | undefined,
  /** 中文：获准的 Story 共享模块，缺省仅允许登记入口。 */
  allowedStoryModules: readonly string[] = entries
): string[] {
  const visited = new Set<string>();
  const issues: string[] = [];
  const visit = (path: string) => {
    if (visited.has(path)) return;
    visited.add(path);
    for (const specifier of readImports(path)) {
      const dependency = resolveImport(specifier, path);
      const identity = `${specifier} ${dependency ?? ''}`;
      if (
        /(?:experimentalStories|videoStories)\/|Prototype|StorybookExamples/.test(
          identity
        ) ||
        /(?:^|\/)\.storybook(?:-experiments|-video)?\//.test(identity) ||
        (/__storybooks__/.test(identity) &&
          !allowedStoryModules.includes(dependency ?? specifier))
      ) {
        issues.push(`${path} 验收依赖不得引入实验或普通 Story：${specifier}`);
      } else if (dependency) visit(dependency);
    }
  };
  for (const entry of entries) visit(entry);
  return issues;
}
