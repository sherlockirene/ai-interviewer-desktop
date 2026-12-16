// 自然云团纯几何：确定性紧凑排布，不改变词条内容或业务状态。
import { buildWordCloudLayout } from './layout';
import type { CloudLayoutNode, CloudToken, WordCloudControls } from './types';

/** 输入为已清洗词条及原展示参数，输出百分比坐标，不改变提取数据。 */
export const buildNaturalCloudLayout = (
  /** 已由原提取函数派生的词条。 */
  tokens: CloudToken[],
  /** 原有间距、字号与种子参数。 */
  controls: WordCloudControls
): CloudLayoutNode[] => {
  const original = buildWordCloudLayout(tokens, controls);
  if (!original.length) return [];
  const center = {
    ...original[0],
    w: Math.min(68, 14 + Array.from(original[0].token.text).length * 4),
    h: 16,
  };
  const placed: CloudLayoutNode[] = [center];
  const spacing = 1.8 + controls.spread / 40;
  for (const [index, node] of original.slice(1).entries()) {
    // 不同优先落点打破同心圆；保留 6px 漂移所需的纵向余量。
    const targetX = 34 + ((index * 19 + (controls.seed % 23)) % 34);
    const targetY = index % 2 === 0 ? 31 : 69;
    let best: CloudLayoutNode | undefined;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const scale of [1, 0.88, 0.76, 0.64]) {
      const w = node.w * scale;
      const h = Math.max(8, node.h * scale);
      for (let y = 15; y <= 85; y += 3.5) {
        for (let x = 8 + w / 2; x <= 92 - w / 2; x += 3) {
          const overlaps = placed.some(
            other =>
              Math.abs(x - other.x) < (w + other.w) / 2 + spacing &&
              Math.abs(y - other.y) < (h + other.h) / 2 + 2
          );
          if (overlaps) continue;
          const score =
            (x - targetX) ** 2 + (y - targetY) ** 2 + (1 - scale) * 2000;
          if (score < bestScore) {
            bestScore = score;
            best = { ...node, x, y, w, h, scale: node.scale * scale };
          }
        }
      }
      if (best) break;
    }
    // 极高密度无法容纳时保留原节点，不静默丢失提取结果。
    placed.push(best ?? node);
  }
  return placed;
};
