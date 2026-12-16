// 动态文字艺术的内容、层级与安全区域契约。
import { describe, expect, it } from 'vitest';
import { buildArtCloudLayout } from '../artLayout';
import type { CloudToken } from '../types';

const tokens: CloudToken[] = ['Java', 'Redis', 'Kafka', 'Kubernetes', '高并发治理', '可观测性建设', '负责内容分发核心链路'].map((text, i) => ({ text, source: i < 4 ? 'skill' : 'project', weight: 2, confidence: 1, fieldKey: String(i) }));
describe('文字艺术构图', () => {
  it('空数据不制造示例词条', () => expect(buildArtCloudLayout([])).toEqual([]));
  it('44 个较长词条也不回退到重叠占位坐标', () => {
    const dense = Array.from({ length: 44 }, (_, i) => ({ ...tokens[0], text: `高并发系统架构与可靠性治理${i}`, fieldKey: String(i) }));
    const layout = buildArtCloudLayout(dense);
    expect(layout).toHaveLength(44);
    for (const [i, n] of layout.entries()) for (const m of layout.slice(i + 1)) expect(Math.abs(n.x - m.x) < (n.w + m.w) / 2 && Math.abs(n.y - m.y) < (n.h + m.h) / 2).toBe(false);
  });
  it('保留词条且相同输入构图稳定', () => {
    const layout = buildArtCloudLayout(tokens);
    expect(layout.map(n => n.token)).toEqual(tokens);
    expect(layout).toEqual(buildArtCloudLayout(tokens));
  });
  it('字号形成显著视觉层级而非等大标签', () => {
    const sizes = buildArtCloudLayout(tokens).map(n => n.fontSize);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(2);
  });
  it('在画布中保留安全区且词条互不碰撞', () => {
    const layout = buildArtCloudLayout(tokens);
    for (const [i, n] of layout.entries()) {
      expect(n.x - n.w / 2).toBeGreaterThanOrEqual(36);
      expect(n.x + n.w / 2).toBeLessThanOrEqual(604);
      expect(n.y - n.h / 2).toBeGreaterThanOrEqual(110);
      expect(n.y + n.h / 2).toBeLessThanOrEqual(374);
      for (const m of layout.slice(i + 1)) expect(Math.abs(n.x - m.x) < (n.w + m.w) / 2 && Math.abs(n.y - m.y) < (n.h + m.h) / 2).toBe(false);
    }
  });
});
