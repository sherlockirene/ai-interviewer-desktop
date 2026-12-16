// 词云视觉角色及减少动态效果的契约，不依赖真实业务请求。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const palette = readFileSync(new URL('../theme.css', import.meta.url), 'utf8');
const motion = readFileSync(new URL('../themeWordCloud.css', import.meta.url), 'utf8');

describe('词云独立视觉角色', () => {
  it('原版花园浅色使用独立纸面角色，不改写暗色词云', () => {
    for (const role of ['ink', 'tone', 'emphasis', 'teal', 'violet', 'line', 'wash', 'lavender']) {
      expect(palette).toContain(`--ui-cloud-paper-${role}:`);
    }
    expect(motion).toContain('[data-theme-mode="light"] .ui-original-garden');
    expect(motion).toContain('--cloud-token-saturation: 0.85');
    expect(motion).toContain('--cloud-token-shadow: none');
    expect(motion).toContain('var(--ui-cloud-paper-line)');
    expect(motion).toContain('--ui-cloud-teal: var(--ui-cloud-paper-teal)');
    expect(motion).toContain('--ui-cloud-violet: var(--ui-cloud-paper-violet)');
  });
  it('三种中心风格使用不同运动并显式停用中心词动画', () => {
    for (const name of ['ui-nebula-current', 'ui-star-parallax', 'ui-garden-unfold']) expect(motion).toContain(name);
    expect(motion).toMatch(/\.ui-centered-headline\s*\{[^}]*animation:\s*none/s);
    expect(motion).toContain('.ui-centered-cloud *');
  });
  it('花园方案用不同的字形与紫色分类，而非仅交换坐标', () => {
    expect(motion).toContain('"Songti SC"');
    expect(motion).toMatch(/\[data-cloud-style="garden"\] \.ui-centered-word\[data-tone="primary"\][^{]*\{[^}]*var\(--ui-cloud-violet\)/s);
  });
  it('文字艺术具有明暗配对色、汇聚动画和静态降级', () => {
    for (const role of ['primary', 'secondary', 'wash']) expect(palette.match(new RegExp(`--ui-cloud-art-${role}:`, 'g'))?.length).toBe(2);
    expect(motion).toContain('ui-art-gather');
    expect(motion).toContain('ui-art-flow');
    expect(motion).toContain('.ui-art-word:hover');
    expect(motion).toContain('.ui-art-cloud');
  });
  it('自然云团采用中央明暗角色并尊重悬停和减少动态效果', () => {
    for (const role of ['surface', 'tone', 'wash']) {
      expect(palette.match(new RegExp(`--ui-cloud-editorial-${role}:`, 'g'))?.length).toBe(2);
    }
    expect(motion).toContain('[data-cloud-drift="horizontal"]');
    expect(motion).toContain('animation-play-state: paused');
    expect(motion).toContain('ui-cloud-arrive');
  });
  it('明暗分别提供背景、正文、分类及光场角色', () => {
    for (const role of ['base', 'ink', 'blue', 'teal', 'violet', 'glow-teal', 'glow-blue']) {
      expect(palette.match(new RegExp(`--ui-cloud-${role}:`, 'g'))?.length).toBe(2);
    }
  });
  it('减少动态效果明确停止光场、词条与节点动画', () => {
    expect(motion).toContain('@media (prefers-reduced-motion: reduce)');
    expect(motion).toContain('animation: none');
  });
  it('词条浮动在五秒内有可见位移且不会大幅脱离布局锚点', () => {
    // 中文：可感知下限为 10px，总行程不超过 16px，避免词条明显错位。
    const duration = motion.match(/animation: ui-cloud-float ([\d.]+)s/);
    const frames = motion.match(/@keyframes ui-cloud-float \{([\s\S]*?)\n\}/)?.[1] ?? '';
    const positions = [...frames.matchAll(/translate: [^;]+? (-?[\d.]+)px;/g)]
      .map(match => Number(match[1]));
    expect(Number(duration?.[1])).toBeLessThanOrEqual(5);
    expect(Math.max(...positions) - Math.min(...positions)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...positions) - Math.min(...positions)).toBeLessThanOrEqual(16);
  });
  it('光场通过可见平移和明暗交替表达流动而不是近乎静止', () => {
    const frames = motion.match(/@keyframes ui-cloud-drift \{([\s\S]*?)\n\}/)?.[1] ?? '';
    const positions = [...frames.matchAll(/translate\((-?[\d.]+)%/g)]
      .map(match => Number(match[1]));
    const opacities = [...frames.matchAll(/opacity: ([\d.]+);/g)]
      .map(match => Number(match[1]));
    expect(Math.max(...positions) - Math.min(...positions)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...opacities) - Math.min(...opacities)).toBeGreaterThanOrEqual(0.35);
  });
});
