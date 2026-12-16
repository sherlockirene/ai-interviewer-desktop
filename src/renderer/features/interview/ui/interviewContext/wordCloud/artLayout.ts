// 动态文字艺术布局的纯展示入口。
import type { CloudToken } from './types';
/** 固定 SVG 坐标系中的展示节点。 */
export interface ArtCloudNode {
  /** 原提取词条，保持引用与内容。 */
  token: CloudToken;
  /** 词条锚点与包围盒，单位为画布坐标。 */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 层级字号，单位为画布坐标。 */
  fontSize: number;
  /** 主题语义分类，不直接保存颜色。 */
  tone: 'primary' | 'secondary' | 'muted';
}
/** 根据清洗后的词条构建稳定展示节点，不读取或改变业务状态。 */
const packArtCloud = (
  /** 原始词条。 */ tokens: CloudToken[],
  /** 整体展示缩放，拥挤时统一缩小而非叠放。 */ densityScale: number
): ArtCloudNode[] | undefined => {
  const nodes: ArtCloudNode[] = [];
  let skillIndex = 0;
  for (const [index, token] of tokens.entries()) {
    // 技能层级与原业务权重分离：这里只决定艺术展示字号。
    const isSkill = token.source === 'skill';
    const size = isSkill
      ? [58, 46, 38, 32, 28, 25][Math.min(skillIndex++, 5)]
      : token.source === 'basic'
        ? 17
        : 20;
    const glyphWidth = Array.from(token.text).reduce(
      (sum, char) => sum + (/[^\u0000-\u00ff]/.test(char) ? 1 : 0.61),
      0
    );
    const initialSize =
      Math.min(size, 530 / Math.max(1, glyphWidth)) * densityScale;
    let chosen: ArtCloudNode | undefined;
    // 紧凑旋涡搜索不是圆周布局：靠近不对称锚点，长句自然落在外围。
    for (const factor of [1, 0.85, 0.7, 0.55, 0.4]) {
      const fontSize = initialSize * factor;
      const w = glyphWidth * fontSize + 10;
      const h = fontSize * 1.15 + 10;
      for (let step = 0; step < 1500; step++) {
        const angle = step * 0.48 + index * 1.7;
        const radius = Math.sqrt(step) * 7;
        const x = 300 + Math.cos(angle) * radius * 1.3;
        const y = 238 + Math.sin(angle) * radius * 0.72;
        if (
          x - w / 2 < 36 ||
          x + w / 2 > 604 ||
          y - h / 2 < 110 ||
          y + h / 2 > 374
        )
          continue;
        if (
          nodes.some(
            n =>
              Math.abs(x - n.x) < (w + n.w) / 2 + 5 &&
              Math.abs(y - n.y) < (h + n.h) / 2 + 3
          )
        )
          continue;
        chosen = {
          token,
          x,
          y,
          w,
          h,
          fontSize,
          tone: isSkill ? (skillIndex % 2 ? 'primary' : 'secondary') : 'muted',
        };
        break;
      }
      if (chosen) break;
    }
    if (!chosen) return undefined;
    nodes.push(chosen);
  }
  return nodes;
};

/** 固定画布内确定性构图；密集输入整体收缩，不丢词条或制造重叠占位。 */
export const buildArtCloudLayout = (
  /** 原派生函数最多输出 44 个清洗词条。 */ tokens: CloudToken[]
): ArtCloudNode[] => {
  for (const scale of [1, 0.8, 0.6, 0.45, 0.32, 0.22, 0.12]) {
    const packed = packArtCloud(tokens, scale);
    if (packed) return packed;
  }
  // 超出正式提取契约的数据显式拒绝，不展示伪造或重叠内容。
  throw new RangeError('Word cloud exceeds presentation capacity');
};
