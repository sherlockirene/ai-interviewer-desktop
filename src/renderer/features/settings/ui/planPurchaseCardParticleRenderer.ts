// 中文：集中负责星芒 Canvas 绘制、位图缓存和无可见像素裁剪。
import {
  APPROVED_PLAN_PARTICLE_SETTINGS,
  type ProjectedPlanParticle,
} from './planPurchaseCardParticlePhysics';

const SPRITE_SCALE = 2;
const STYLE_STEPS_PER_PIXEL = 8;
const MAX_SPRITE_SIZE = 128;
const DEFAULT_MAX_ENTRIES = 768;
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

/** 中文：精灵缓存的限制及测试用画布工厂。 */
export interface PlanParticleSpriteCacheOptions {
  /** 中文：缓存最多保留的星点样式数量。 */
  maxEntries?: number;
  /** 中文：缓存位图的总内存上限，单位为估算字节数。 */
  maxBytes?: number;
  /** 中文：创建离屏画布；生产环境使用浏览器 DOM Canvas。 */
  createCanvas?: () => HTMLCanvasElement;
  /** 中文：单个星点位图允许的最大 CSS 像素边长。 */
  maxSpriteSize?: number;
}

export interface PlanParticleSprite {
  /** 中文：绘制完成的透明背景星点位图。 */
  canvas: HTMLCanvasElement;
  /** 中文：位图对应的显示边长，单位为 CSS 像素。 */
  size: number;
  /** 中文：当前缓存项占用的估算内存字节数。 */
  bytes: number;
}

interface QuantizedValue {
  /** 中文：量化后的整数，用于构造稳定缓存键。 */
  bucket: number;
  /** 中文：量化后的数值，用于位图绘制。 */
  value: number;
}

/** 中文：限制内存的 LRU 星点缓存；三张套餐卡共享同一缓存实例。 */
export class PlanParticleSpriteCache {
  private readonly sprites = new Map<string, PlanParticleSprite>();
  private readonly maxEntries: number;
  private readonly maxBytes: number;
  private readonly maxSpriteSize: number;
  private readonly createCanvas: () => HTMLCanvasElement;
  private usedBytes = 0;

  constructor(options: PlanParticleSpriteCacheOptions = {}) {
    this.maxEntries = Math.max(
      1,
      Math.trunc(options.maxEntries ?? DEFAULT_MAX_ENTRIES)
    );
    this.maxBytes = Math.max(
      1,
      Math.trunc(options.maxBytes ?? DEFAULT_MAX_BYTES)
    );
    this.maxSpriteSize = Math.max(1, options.maxSpriteSize ?? MAX_SPRITE_SIZE);
    this.createCanvas =
      options.createCanvas ?? (() => document.createElement('canvas'));
  }

  /** 中文：当前缓存项数量，用于确定性测试和诊断。 */
  get size(): number {
    return this.sprites.size;
  }

  /** 中文：为当前星点取得可复用位图；超限或 Canvas 不可用时返回空。 */
  getSprite(
    /** 中文：包含屏幕位置、星芒几何和闪烁亮度的当前投影。 */
    projected: ProjectedPlanParticle,
    /** 中文：星芒与光晕使用的颜色。 */
    particleColor: string
  ): PlanParticleSprite | null {
    const style = quantizeParticleStyle(projected);
    const haloRadius = Math.max(2, style.rayLength * 1.55 + 2);
    const size = Math.ceil((haloRadius + 1) * 2 * SPRITE_SCALE) / SPRITE_SCALE;
    if (!Number.isFinite(size) || size > this.maxSpriteSize) {
      return null;
    }

    const pixelWidth = Math.ceil(size * SPRITE_SCALE);
    const bytes = pixelWidth * pixelWidth * 4;
    if (bytes > this.maxBytes) return null;

    const key = [
      particleColor,
      style.diameterBucket.toString(),
      style.rayLengthBucket.toString(),
      style.glowRatio.toFixed(5),
    ].join(':');
    const cached = this.sprites.get(key);
    if (cached) {
      this.sprites.delete(key);
      this.sprites.set(key, cached);
      return cached;
    }

    const canvas = this.createCanvas();
    canvas.width = pixelWidth;
    canvas.height = pixelWidth;
    const context = canvas.getContext('2d');
    if (!context) return null;

    const origin = size / 2;
    context.setTransform(
      SPRITE_SCALE,
      0,
      0,
      SPRITE_SCALE,
      origin * SPRITE_SCALE,
      origin * SPRITE_SCALE
    );
    drawPlanParticleDirect(
      context,
      {
        ...projected,
        x: 0,
        y: 0,
        diameter: style.diameter,
        opacity: 1,
        glowOpacity: style.glowRatio,
        rayLength: style.rayLength,
      },
      particleColor
    );

    const sprite = { canvas, size, bytes };
    this.sprites.set(key, sprite);
    this.usedBytes += bytes;
    this.evictOldest();
    return sprite;
  }

  private evictOldest(): void {
    while (
      this.sprites.size > this.maxEntries ||
      this.usedBytes > this.maxBytes
    ) {
      const oldest = this.sprites.entries().next().value as
        | [string, PlanParticleSprite]
        | undefined;
      if (!oldest) return;
      this.sprites.delete(oldest[0]);
      this.usedBytes -= oldest[1].bytes;
    }
  }
}

/** 中文：三张套餐卡共享缓存，避免每张卡重复生成相同星点样式。 */
export const PLAN_PARTICLE_SPRITE_CACHE = new PlanParticleSpriteCache();

/** 中文：将投影后的星点画到屏幕画布；缓存不可用时使用原始路径。 */
export function drawPlanParticle(
  /** 中文：套餐卡的屏幕 Canvas 2D 上下文。 */
  context: CanvasRenderingContext2D,
  /** 中文：当前动画帧中的星点投影。 */
  projected: ProjectedPlanParticle,
  /** 中文：星点和光晕颜色。 */
  particleColor: string,
  /** 中文：传入缓存即启用复用预绘位图，传空则直接逐粒子绘制。 */
  cache: PlanParticleSpriteCache | null
): void {
  const sprite = cache?.getSprite(projected, particleColor);
  if (!sprite) {
    drawPlanParticleDirect(context, projected, particleColor);
    return;
  }

  // 中文：亮度每帧变化但不改变星芒形状；由主画布实时缩放缓存精灵透明度。
  context.globalAlpha = projected.opacity;
  context.drawImage(
    sprite.canvas,
    projected.x - sprite.size / 2,
    projected.y - sprite.size / 2,
    sprite.size,
    sprite.size
  );
}

/** 中文：判断星芒及外围光晕是否完全离开卡片可见区域。 */
export function isProjectedPlanParticleVisible(
  /** 中文：当前星点投影。 */
  projected: ProjectedPlanParticle,
  /** 中文：卡片画布宽度，单位为 CSS 像素。 */
  width: number,
  /** 中文：卡片画布高度，单位为 CSS 像素。 */
  height: number
): boolean {
  const haloRadius = Math.max(2, projected.rayLength * 1.55 + 2);
  const visibleRadius = haloRadius + 1;
  return (
    projected.x + visibleRadius >= 0 &&
    projected.x - visibleRadius <= width &&
    projected.y + visibleRadius >= 0 &&
    projected.y - visibleRadius <= height
  );
}

/** 中文：仅量化几何样式到 0.125px；闪烁亮度由主画布逐帧实时应用。 */
function quantizeParticleStyle(projected: ProjectedPlanParticle) {
  const diameter = quantize(projected.diameter, STYLE_STEPS_PER_PIXEL);
  const rayLength = quantize(projected.rayLength, STYLE_STEPS_PER_PIXEL);
  const glowRatio =
    projected.opacity > 0 ? projected.glowOpacity / projected.opacity : 0;
  return {
    diameterBucket: diameter.bucket,
    diameter: diameter.value,
    rayLengthBucket: rayLength.bucket,
    rayLength: rayLength.value,
    glowRatio,
  };
}

/** 中文：按指定步数四舍五入，同时保留稳定的整数键。 */
function quantize(value: number, steps: number): QuantizedValue {
  const bucket = Math.round(value * steps);
  return { bucket, value: bucket / steps };
}

/** 中文：原有逐粒子渐变与星芒绘制，作为缓存建图和安全回退路径。 */
function drawPlanParticleDirect(
  /** 中文：目标画布上下文；离屏画布会先设置 2 倍绘制变换。 */
  context: CanvasRenderingContext2D,
  /** 中文：星芒位置、尺寸和亮度。 */
  projected: ProjectedPlanParticle,
  /** 中文：星点与光晕颜色。 */
  particleColor: string
): void {
  const particleRgb = [1, 3, 5]
    .map(offset => Number.parseInt(particleColor.slice(offset, offset + 2), 16))
    .join(', ');
  const radius = Math.max(0.5, projected.diameter / 2);
  const haloRadius = Math.max(2, projected.rayLength * 1.55 + 2);
  const halo = context.createRadialGradient(
    projected.x,
    projected.y,
    0,
    projected.x,
    projected.y,
    haloRadius
  );
  halo.addColorStop(0, `rgba(${particleRgb}, ${projected.glowOpacity})`);
  halo.addColorStop(
    0.25,
    `rgba(${particleRgb}, ${projected.glowOpacity * 0.49})`
  );
  halo.addColorStop(
    0.5,
    `rgba(${particleRgb}, ${projected.glowOpacity * 0.24})`
  );
  halo.addColorStop(
    1,
    `rgba(${particleRgb}, ${projected.glowOpacity * 0.057})`
  );
  context.globalAlpha = 1;
  context.fillStyle = halo;
  context.beginPath();
  context.arc(projected.x, projected.y, haloRadius, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = particleColor;
  context.globalAlpha = projected.opacity;
  const rayLength = projected.rayLength;
  const rayHalfWidth = rayLength * 0.14;
  context.lineWidth = APPROVED_PLAN_PARTICLE_SETTINGS.sparkleSoftEdge * 2;
  context.lineJoin = 'round';
  context.strokeStyle = particleColor;
  for (const angle of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
    const directionX = Math.cos(angle);
    const directionY = Math.sin(angle);
    const perpendicularX = -directionY;
    const perpendicularY = directionX;
    context.beginPath();
    context.moveTo(
      projected.x - perpendicularX * rayHalfWidth,
      projected.y - perpendicularY * rayHalfWidth
    );
    context.lineTo(
      projected.x + directionX * rayLength,
      projected.y + directionY * rayLength
    );
    context.lineTo(
      projected.x + perpendicularX * rayHalfWidth,
      projected.y + perpendicularY * rayHalfWidth
    );
    context.closePath();
    // 中文：实验着色器使用 0.7px 软边；保留原星芒边缘覆盖方式。
    context.globalAlpha = projected.opacity * 0.5;
    context.stroke();
    context.globalAlpha = projected.opacity;
    context.fill();
  }

  context.globalAlpha = projected.opacity * 0.5;
  context.beginPath();
  context.arc(projected.x, projected.y, radius * 0.32, 0, Math.PI * 2);
  context.stroke();
  context.globalAlpha = projected.opacity;
  context.fill();
  context.globalAlpha = 1;
}
