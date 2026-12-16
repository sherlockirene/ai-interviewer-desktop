// 中文：验证粒子精灵缓存复用、容量边界及无像素可见时的安全裁剪。
import { describe, expect, it, vi } from 'vitest';
import {
  drawPlanParticle,
  isProjectedPlanParticleVisible,
  PlanParticleSpriteCache,
} from '../planPurchaseCardParticleRenderer';
import type { ProjectedPlanParticle } from '../planPurchaseCardParticlePhysics';

const particle: ProjectedPlanParticle = {
  x: 80,
  y: 60,
  diameter: 4.25,
  opacity: 0.72,
  twinkle: 0.8,
  glowOpacity: 0.1152,
  rayLength: 3.4,
  shape: 'sparkle',
};

const createCanvasFactory = () => {
  const context = {
    setTransform: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
  };
  const canvases: HTMLCanvasElement[] = [];
  const createCanvas = vi.fn(() => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
    } as unknown as HTMLCanvasElement;
    canvases.push(canvas);
    return canvas;
  });
  return { createCanvas, canvases, context };
};

describe('PlanParticleSpriteCache', () => {
  it('复用同一视觉样式，不把位置和微小动画变化放进缓存键', () => {
    const { createCanvas, canvases } = createCanvasFactory();
    const cache = new PlanParticleSpriteCache({ createCanvas });

    const first = cache.getSprite(particle, '#ffffff');
    const moved = cache.getSprite(
      {
        ...particle,
        x: 180,
        y: 140,
        diameter: particle.diameter + 0.02,
        opacity: 0.31,
        glowOpacity: 0.0496,
      },
      '#ffffff'
    );

    expect(first).not.toBeNull();
    expect(moved).toBe(first);
    expect(createCanvas).toHaveBeenCalledTimes(1);
    expect(canvases).toHaveLength(1);
  });

  it('不同几何生成独立精灵并按最近最少使用顺序限制数量', () => {
    const { createCanvas } = createCanvasFactory();
    const cache = new PlanParticleSpriteCache({
      createCanvas,
      maxEntries: 2,
    });

    const first = cache.getSprite(particle, '#ffffff');
    cache.getSprite(
      { ...particle, opacity: 0.2, glowOpacity: 0.032 },
      '#ffffff'
    );
    const second = cache.getSprite(
      { ...particle, diameter: particle.diameter + 1 },
      '#ffffff'
    );
    const firstAgain = cache.getSprite(particle, '#ffffff');
    cache.getSprite({ ...particle, rayLength: particle.rayLength + 1 }, '#ffffff');
    const evictedSecond = cache.getSprite(
      { ...particle, diameter: particle.diameter + 1 },
      '#ffffff'
    );

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(firstAgain).toBe(first);
    expect(evictedSecond).not.toBe(second);
    expect(cache.size).toBe(2);
    expect(createCanvas).toHaveBeenCalledTimes(4);
  });

  it('过大的星点不进入位图缓存，交由调用方保留原绘制路径', () => {
    const { createCanvas } = createCanvasFactory();
    const cache = new PlanParticleSpriteCache({
      createCanvas,
      maxSpriteSize: 32,
    });

    expect(
      cache.getSprite({ ...particle, rayLength: 40 }, '#ffffff')
    ).toBeNull();
    expect(createCanvas).not.toHaveBeenCalled();
  });

  it('缓存总像素内存达到上限时淘汰旧位图', () => {
    const { createCanvas } = createCanvasFactory();
    const cache = new PlanParticleSpriteCache({
      createCanvas,
      maxBytes: 5000,
    });

    cache.getSprite(particle, '#ffffff');
    cache.getSprite({ ...particle, diameter: particle.diameter + 1 }, '#ffffff');

    expect(cache.size).toBe(1);
    expect(createCanvas).toHaveBeenCalledTimes(2);
  });
});

describe('drawPlanParticle', () => {
  it('缓存仅保存星芒形状，逐帧透明度仍由主画布实时应用', () => {
    const { createCanvas } = createCanvasFactory();
    const cache = new PlanParticleSpriteCache({ createCanvas });
    const target = { drawImage: vi.fn(), globalAlpha: 1 } as unknown as CanvasRenderingContext2D;

    drawPlanParticle(target, particle, '#ffffff', cache);
    expect(target.globalAlpha).toBe(particle.opacity);

    const dimmed = { ...particle, opacity: 0.31, glowOpacity: 0.0496 };
    drawPlanParticle(target, dimmed, '#ffffff', cache);

    expect(target.globalAlpha).toBe(dimmed.opacity);
    expect(target.drawImage).toHaveBeenCalledTimes(2);
    expect(createCanvas).toHaveBeenCalledTimes(1);
  });
});

describe('isProjectedPlanParticleVisible', () => {
  it('只跳过超出光晕和星芒范围的粒子', () => {
    expect(
      isProjectedPlanParticleVisible({ ...particle, x: -6 }, 320, 320)
    ).toBe(true);
    expect(
      isProjectedPlanParticleVisible({ ...particle, x: -9 }, 320, 320)
    ).toBe(false);
    expect(isProjectedPlanParticleVisible(particle, 320, 320)).toBe(true);
  });
});
