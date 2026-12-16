// 中文：共用图文混合页核对提示，长页码列表按需展开。

/** 中文：文档核对提示所需的页码和已本地化文案。 */
export interface DocumentLayoutWarningProps {
  /** 中文：需要检查正文完整性及顺序的页号。 */
  pages: number[];
  /** 中文：包含具体页号的提示文案。 */
  describe: (pages: number[]) => string;
  /** 中文：页数较多时显示的简短摘要。 */
  summarize?: (count: number) => string;
}

/** 中文：长文档默认只显示页数，用户可展开查看完整页码。 */
export const DocumentLayoutWarning = ({
  pages,
  describe,
  summarize,
}: DocumentLayoutWarningProps) =>
  pages.length > 6 && summarize ? (
    <details className="text-xs text-[var(--ui-text-secondary)]">
      <summary className="cursor-pointer">{summarize(pages.length)}</summary>
      <p className="mt-1 break-words">{describe(pages)}</p>
    </details>
  ) : (
    <output className="block text-xs text-[var(--ui-text-secondary)]">
      {describe(pages)}
    </output>
  );
