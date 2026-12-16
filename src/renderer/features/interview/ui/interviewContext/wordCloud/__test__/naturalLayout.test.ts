// 自然云团的保留数据、确定性及几何避让契约。
import { describe, expect, it } from 'vitest';
import { buildNaturalCloudLayout } from '../naturalLayout';
import type { CloudToken, WordCloudControls } from '../types';

const controls: WordCloudControls = { spread: 54, fontScale: 58, colorIntensity: 62, lineDensity: 46, seed: 42 };
const tokens: CloudToken[] = ['周航', 'Java', 'Redis', 'Kafka', 'Kubernetes', 'MySQL', '后端开发工程师', '高并发治理', '可观测性建设', '负责内容分发核心链路', '推进稳定性与容量治理', '4年'].map((text, index) => ({ text, weight: index === 0 ? 4 : 2, source: 'skill', confidence: 1, fieldKey: `word-${index}` }));

describe('自然云团布局', () => {
  it('保留所有词条、主词居中且相同种子布局稳定', () => {
    const layout = buildNaturalCloudLayout(tokens, controls);
    expect(layout.map(node => node.token.text).sort()).toEqual(tokens.map(token => token.text).sort());
    expect(layout[0]).toMatchObject({ x: 50, y: 50, isCenter: true });
    expect(layout).toEqual(buildNaturalCloudLayout(tokens, controls));
  });
  it('不同词条有不同纵深而不是沿一个椭圆排布', () => {
    const layout = buildNaturalCloudLayout(tokens, controls).slice(1);
    const radii = layout.map(node => Math.hypot(node.x - 50, (node.y - 50) / 0.82));
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(12);
    for (let i = 0; i < layout.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        expect(Math.abs(layout[i].x - layout[j].x) < (layout[i].w + layout[j].w) / 2 && Math.abs(layout[i].y - layout[j].y) < (layout[i].h + layout[j].h) / 2).toBe(false);
      }
    }
  });
});
