// 中文：用原生 Canvas 复现已确认的三维星芒效果，避免依赖实验组件。
import { useEffect, useRef } from 'react';
import {
  APPROVED_PLAN_PARTICLE_SETTINGS,
  createPlanParticles,
  projectPlanParticle,
} from './planPurchaseCardParticlePhysics';
import {
  PLAN_PARTICLE_SPRITE_CACHE,
  drawPlanParticle,
  isProjectedPlanParticleVisible,
} from './planPurchaseCardParticleRenderer';

/** 中文：正式卡片星场只按套餐目录序号生成稳定的粒子布局。 */
export interface PlanPurchaseCardParticleFieldProps {
  /** 中文：套餐目录顺序，用于稳定生成每张卡片的独立星场。 */
  variation: number;
}

/** 中文：绘制三维透视星芒、深度漂浮和鼠标排斥效果的装饰层。 */
export function PlanPurchaseCardParticleField({
  variation,
}: PlanPurchaseCardParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    const card = canvas.closest<HTMLElement>('[data-plan-purchase-card]');
    const particleColor = APPROVED_PLAN_PARTICLE_SETTINGS.particleColor;
    const particles = createPlanParticles(variation);
    const reducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const pointer = { x: 0, y: 0, active: false };
    let width = 1;
    let height = 1;
    let pixelRatio = 1;
    let clock = 0;
    let travel = 0;
    let previousTime: number | null = null;
    let animationFrame: number | null = null;
    let isDisposed = false;

    const resizeCanvas = () => {
      const rect = card?.getBoundingClientRect();
      width = Math.max(1, rect?.width || canvas.clientWidth || 320);
      height = Math.max(1, rect?.height || canvas.clientHeight || 320);
      pixelRatio = APPROVED_PLAN_PARTICLE_SETTINGS.pixelRatio;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = 'source-over';

      for (const particle of particles) {
        const projected = projectPlanParticle(particle, {
          width,
          height,
          clock,
          travel,
          pointer: pointer.active ? pointer : undefined,
        });
        if (!projected || projected.opacity < 0.002) continue;
        if (!isProjectedPlanParticleVisible(projected, width, height)) continue;
        drawPlanParticle(
          context,
          projected,
          particleColor,
          PLAN_PARTICLE_SPRITE_CACHE
        );
      }

      context.globalAlpha = 1;
    };

    const handleResize = () => {
      resizeCanvas();
      draw();
    };

    const animate = (time: number) => {
      animationFrame = null;
      if (isDisposed || document.hidden) return;

      const delta =
        previousTime === null
          ? 0
          : Math.min((time - previousTime) / 1000, 0.05);
      previousTime = time;
      if (!reducedMotion) {
        clock += delta * APPROVED_PLAN_PARTICLE_SETTINGS.speed;
        travel +=
          delta *
          APPROVED_PLAN_PARTICLE_SETTINGS.driftSpeed *
          APPROVED_PLAN_PARTICLE_SETTINGS.depth *
          0.6;
      }
      draw();
      animationFrame = window.requestAnimationFrame(animate);
    };

    const startAnimation = () => {
      if (!reducedMotion && !document.hidden && animationFrame === null) {
        animationFrame = window.requestAnimationFrame(animate);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const rect = card?.getBoundingClientRect();
      if (!rect) return;
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
      if (reducedMotion) draw();
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      if (reducedMotion) draw();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animationFrame !== null) {
          window.cancelAnimationFrame(animationFrame);
          animationFrame = null;
        }
        previousTime = null;
        return;
      }
      draw();
      startAnimation();
    };

    const resizeObserver =
      card && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleResize)
        : null;
    if (card) resizeObserver?.observe(card);
    resizeCanvas();
    draw();
    startAnimation();
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    card?.addEventListener('pointermove', handlePointerMove);
    card?.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      isDisposed = true;
      if (animationFrame !== null) {
        window.cancelAnimationFrame(animationFrame);
      }
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      card?.removeEventListener('pointermove', handlePointerMove);
      card?.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [variation]);

  return (
    <div
      aria-hidden="true"
      className="account-plan-purchase__particles"
      data-testid="plan-purchase-particle-field"
      data-particle-count={APPROVED_PLAN_PARTICLE_SETTINGS.particleCount}
      data-particle-shape={APPROVED_PLAN_PARTICLE_SETTINGS.shape}
      data-particle-color={APPROVED_PLAN_PARTICLE_SETTINGS.particleColor}
      data-pixel-ratio={APPROVED_PLAN_PARTICLE_SETTINGS.pixelRatio}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}
