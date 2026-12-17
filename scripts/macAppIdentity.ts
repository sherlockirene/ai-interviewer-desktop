// Resolves the macOS Bundle ID from the package metadata used by the app.

export type MacAppIdentifierInput = {
  /** 中文：package.json 中的应用名称。 */
  packageName: string;
  /** 中文：package.json 中的作者名称。 */
  authorName: string;
};

/** 生成与 electron-builder 一致的 macOS Bundle ID。 */
export const resolveMacAppIdentifier = ({
  packageName,
  authorName,
}: MacAppIdentifierInput): string => {
  // 与打包器保持一致，移除本地化作者名中的非 Bundle ID 字符。
  const author = authorName.replace(/\s+/g, '-').replace(/[^a-zA-Z0-9.-]/g, '');
  return `com.${author}.${packageName}`.toLowerCase();
};
