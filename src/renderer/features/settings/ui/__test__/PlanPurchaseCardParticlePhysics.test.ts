// 中文：锁定正式套餐卡粒子场与已确认实验参数、透视和交互一致。
import { describe, expect, it } from 'vitest';
import {
  APPROVED_PLAN_PARTICLE_SETTINGS,
  createPlanParticles,
  projectPlanParticle,
} from '../planPurchaseCardParticlePhysics';

describe('套餐卡片粒子物理', () => {
  it('正式粒子参数与确认的实验参数一致', () => {
    expect(APPROVED_PLAN_PARTICLE_SETTINGS).toMatchObject({
      particleCount: 400,
      density: 10,
      spread: 5.5,
      brightness: 2.8,
      particleBaseSize: 50,
      sizeRandomness: 0.58,
      glow: 0.4,
      twinkle: 0.6,
      speed: 0.12,
      driftSpeed: 0.4,
      hoverRadius: 110,
      particleHoverFactor: 1,
      particleColor: '#ffffff',
      pixelRatio: 1,
      sparkleSoftEdge: 0.7,
      shape: 'sparkle',
    });
  });

  it('按稳定种子创建实验确认数量的三维星点', () => {
    const first = createPlanParticles(1);
    const repeated = createPlanParticles(1);
    const otherTier = createPlanParticles(2);

    expect(first).toHaveLength(400);
    expect(first[0]).toEqual(repeated[0]);
    expect(first[0]).not.toEqual(otherTier[0]);
  });

  it('透视投影产生尺寸层次，并随星点向前漂浮改变', () => {
    const particle = {
      x: 0.2,
      y: -0.1,
      z: 0.4,
      randomX: 0.8,
      randomY: 0.25,
      randomZ: 0.7,
      randomW: 0.4,
    };
    const nearFrame = {
      width: 360,
      height: 520,
      clock: 2,
      travel: 0,
    };
    const farFrame = { ...nearFrame, travel: 12 };
    const near = projectPlanParticle(particle, nearFrame);
    const far = projectPlanParticle(particle, farFrame);

    expect(near).not.toBeNull();
    expect(far).not.toBeNull();
    expect(near?.diameter).toBeGreaterThan(1);
    expect(near?.diameter).not.toBe(far?.diameter);
    expect(near?.x).not.toBe(far?.x);
    expect(near?.shape).toBe('sparkle');
  });

  it('高频闪烁随时间变化，亮度应用确认的 2.8 倍参数', () => {
    const particle = {
      x: 0.1,
      y: 0.2,
      z: -0.2,
      randomX: 0.5,
      randomY: 0.05,
      randomZ: 0.2,
      randomW: 0.8,
    };
    const frame = { width: 360, height: 520, travel: 0 };
    const first = projectPlanParticle(particle, { ...frame, clock: 0.2 });
    const second = projectPlanParticle(particle, { ...frame, clock: 0.8 });

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(first?.opacity).not.toBe(second?.opacity);
    expect(Math.max(first?.opacity ?? 0, second?.opacity ?? 0)).toBeGreaterThan(
      0.2
    );
  });

  it('鼠标在 110 像素范围内推开星点，范围外不改变位置', () => {
    const particle = {
      x: 0,
      y: 0,
      z: 0,
      randomX: 0.5,
      randomY: 0.5,
      randomZ: 0.5,
      randomW: 0.5,
    };
    const frame = { width: 360, height: 520, clock: 1, travel: 0 };
    const base = projectPlanParticle(particle, frame);
    expect(base).not.toBeNull();
    if (!base) return;

    const inside = projectPlanParticle(particle, {
      ...frame,
      pointer: { x: base.x + 30, y: base.y, active: true },
    });
    const outside = projectPlanParticle(particle, {
      ...frame,
      pointer: { x: base.x + 500, y: base.y, active: true },
    });

    expect(inside?.x).toBeLessThan(base.x);
    expect(Math.abs((outside?.x ?? 0) - base.x)).toBeLessThan(2);
  });
});
