// 三种中心词构图的内容、避让与差异契约。
import { describe, expect, it } from 'vitest';
import { buildCenteredCloudLayout } from '../centeredLayout';
import type { CloudToken } from '../types';
const tokens: CloudToken[] = ['Java', 'Redis', 'Kafka', 'Kubernetes', '高并发治理', '可观测性建设', '负责内容分发核心链路'].map((text, i) => ({ text, source: i < 4 ? 'skill' : 'project', weight: 2, confidence: 1, fieldKey: String(i) }));
describe('中心词三种构图', () => {
  for (const variant of ['nebula', 'constellation', 'garden'] as const) {
    it(`${variant} 长中心词和高密度内容仍不丢词条`, () => {
      const dense = Array.from({length:44},(_,i)=>({...tokens[0],text:`系统可靠性与并发治理${i}`,fieldKey:String(i)}));
      const {nodes,center} = buildCenteredCloudLayout(dense,'高级后端开发工程师',variant);
      expect(nodes).toHaveLength(44);
      const all = [...nodes,center];
      for (const [i,n] of all.entries()) for (const m of all.slice(i+1)) expect(Math.abs(n.x-m.x)<(n.w+m.w)/2 && Math.abs(n.y-m.y)<(n.h+m.h)/2).toBe(false);
    });
    it(`${variant} 保留内容并避让中心词和其他词条`, () => {
      const result = buildCenteredCloudLayout(tokens, '周航', variant);
      expect(result.nodes.map(n => n.token)).toEqual(tokens);
      expect(result.center).toMatchObject({ x: 320, y: 200 });
      const all = [...result.nodes, result.center];
      for (const [i, n] of all.entries()) {
        expect(n.x - n.w / 2).toBeGreaterThanOrEqual(28);
        expect(n.x + n.w / 2).toBeLessThanOrEqual(612);
        for (const m of all.slice(i + 1)) expect(Math.abs(n.x - m.x) < (n.w + m.w) / 2 && Math.abs(n.y - m.y) < (n.h + m.h) / 2).toBe(false);
      }
    });
  }
  it('三版不是复用同一份位置只换颜色', () => {
    const results = ['nebula', 'constellation', 'garden'].map(v => buildCenteredCloudLayout(tokens, '后端开发工程师', v as 'nebula').nodes);
    expect(results[0]).not.toEqual(results[1]);
    expect(results[1]).not.toEqual(results[2]);
  });
});
