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
}: MacAppIdentifierInput): string =>
  `com.${authorName.replace(/\s+/g, '-')}.${packageName}`.toLowerCase();
