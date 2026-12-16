// 中文：按 PDF 文本坐标组织行，并识别重复出现的双栏间隙。
import type { TextItem } from 'pdfjs-dist/types/src/display/api';

/** 中文：文本项在 PDF 原始页面坐标中的位置与覆盖范围。 */
interface PositionedText {
  /** 中文：PDF.js 提取到的实际文字。 */
  text: string;
  /** 中文：文字左侧的横向坐标。 */
  x: number;
  /** 中文：文字基线的纵向坐标。 */
  y: number;
  /** 中文：文本项占用的横向宽度。 */
  width: number;
  /** 中文：文本项高度，用于同行位置容差。 */
  height: number;
}

/** 中文：同一基线附近的文本项集合。 */
interface TextLine {
  /** 中文：当前行用于纵向排序的基线。 */
  y: number;
  /** 中文：按横向位置排序前的文本项。 */
  items: PositionedText[];
}

const lineText = (items: PositionedText[]): string =>
  items
    .sort((left, right) => left.x - right.x)
    .map(item => item.text)
    .join(' ')
    .trim();

const makeLines = (items: TextItem[]): TextLine[] => {
  const lines: TextLine[] = [];
  const positions = items
    .filter(item => item.str.trim())
    .map(item => ({
      text: item.str,
      x: item.transform[4] as number,
      y: item.transform[5] as number,
      width: item.width,
      height: item.height || 10,
    }))
    .sort((left, right) => right.y - left.y || left.x - right.x);
  for (const item of positions) {
    const line = lines.find(
      candidate =>
        Math.abs(candidate.y - item.y) <= Math.max(2, item.height * 0.25)
    );
    if (line) line.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  for (const line of lines) line.items.sort((left, right) => left.x - right.x);
  return lines;
};

const hasGutter = (line: TextLine, split: number): boolean => {
  const left = line.items.some(item => item.x + item.width < split);
  const right = line.items.some(item => item.x > split);
  const crossing = line.items.some(
    item => item.x <= split && item.x + item.width >= split
  );
  return left && right && !crossing;
};

const findGutter = (lines: TextLine[]): number | undefined => {
  let best: number | undefined;
  let support = 1;
  for (const line of lines) {
    for (let index = 1; index < line.items.length; index += 1) {
      const previous = line.items[index - 1];
      const next = line.items[index];
      const gapStart = previous.x + previous.width;
      if (next.x - gapStart < 24) continue;
      const split = (gapStart + next.x) / 2;
      const matches = lines.filter(candidate =>
        hasGutter(candidate, split)
      ).length;
      if (matches > support) {
        best = split;
        support = matches;
      }
    }
  }
  return best;
};

/**
 * 中文：保持页内标题/页脚顺序；重复双栏区域先读完整左栏再读右栏。
 * @param items 当前页从 PDF.js 取得的文本项和位置。
 */
export const orderPdfTextLines = (items: TextItem[]): string[] => {
  const lines = makeLines(items);
  const split = findGutter(lines);
  if (split === undefined) return lines.map(line => lineText(line.items));
  const indexes = lines.flatMap((line, index) =>
    hasGutter(line, split) ? [index] : []
  );
  const first = indexes[0];
  const last = indexes[indexes.length - 1];
  const columns = lines.slice(first, last + 1);
  const left = columns.map(line =>
    lineText(line.items.filter(item => item.x < split))
  );
  const right = columns.map(line =>
    lineText(line.items.filter(item => item.x >= split))
  );
  return [
    ...lines.slice(0, first).map(line => lineText(line.items)),
    ...left,
    ...right,
    ...lines.slice(last + 1).map(line => lineText(line.items)),
  ].filter(Boolean);
};
