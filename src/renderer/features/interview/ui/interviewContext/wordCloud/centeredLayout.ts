// 三种中心词构图的纯展示几何，与业务权重和存储隔离。
import type { ArtCloudNode } from './artLayout';
import type { CloudToken } from './types';
/** 用户比较的三种视觉风格。 */
export type CenteredCloudVariant = 'nebula' | 'constellation' | 'garden';
/** 中心文字的静态安全区域，单位为 SVG 坐标。 */
export interface CloudCenter {
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
}
/** 统一的几何输出，词条与中心分离便于静态主词。 */
export interface CenteredCloudLayout {
  center: CloudCenter;
  nodes: ArtCloudNode[];
}
/** 从实际派生词条和标题构造三种可比较的确定性几何。 */
const glyphs = (/** 展示文字。 */ text: string) =>
  Array.from(text).reduce(
    (sum, c) => sum + (/[^\u0000-\u00ff]/.test(c) ? 1 : 0.64),
    0
  );

/** 固定画布构图，不改变提取顺序；包围盒含运动余量。 */
export const buildCenteredCloudLayout = (
  /** 派生词条。 */ tokens: CloudToken[],
  /** 中心姓名或岗位。 */ headline: string,
  /** 展示风格。 */ variant: CenteredCloudVariant
): CenteredCloudLayout => {
  const fontSize = Math.min(
    headline.length < 6 ? 58 : 40,
    480 / Math.max(1, glyphs(headline))
  );
  const center: CloudCenter = {
    x: 320,
    y: 200,
    w: glyphs(headline) * fontSize + 32,
    h: fontSize * 1.2 + 32,
    fontSize,
  };
  for (const density of [1, 0.8, 0.6, 0.45, 0.3, 0.2, 0.12]) {
    const nodes: ArtCloudNode[] = [];
    for (const [index, token] of tokens.entries()) {
      const skill = token.source === 'skill';
      const size =
        (skill
          ? (variant === 'garden' ? 30 : variant === 'nebula' ? 32 : 27) -
            (index % 4) * 2
          : 19) * density;
      const fontSize = Math.min(size, 500 / Math.max(1, glyphs(token.text)));
      const w = glyphs(token.text) * fontSize + 18;
      const h = fontSize * 1.25 + 18;
      // 星云自然错落、星群更疏朗、花园聚成三个不规则文字簇。
      const angle = index * 2.399;
      const radius =
        variant === 'constellation'
          ? 205
          : variant === 'nebula'
            ? 130 + (index % 3) * 35
            : 110;
      const targetX =
        variant === 'garden'
          ? [190, 440, 320][index % 3]
          : 320 + Math.cos(angle) * radius;
      const targetY =
        variant === 'garden'
          ? [130, 160, 295][index % 3]
          : 200 + Math.sin(angle) * radius * 0.66;
      let best: ArtCloudNode | undefined;
      let score = Number.POSITIVE_INFINITY;
      for (let y = 30 + h / 2; y <= 370 - h / 2; y += 5) {
        for (let x = 28 + w / 2; x <= 612 - w / 2; x += 5) {
          if (
            [center, ...nodes].some(
              n =>
                Math.abs(x - n.x) < (w + n.w) / 2 + 4 &&
                Math.abs(y - n.y) < (h + n.h) / 2 + 3
            )
          )
            continue;
          const next = (x - targetX) ** 2 + (y - targetY) ** 2;
          if (next < score) {
            score = next;
            best = {
              token,
              x,
              y,
              w,
              h,
              fontSize,
              tone: skill ? (index % 2 ? 'secondary' : 'primary') : 'muted',
            };
          }
        }
      }
      if (!best) break;
      nodes.push(best);
    }
    if (nodes.length === tokens.length) return { center, nodes };
  }
  throw new RangeError('Word cloud exceeds presentation capacity');
};
