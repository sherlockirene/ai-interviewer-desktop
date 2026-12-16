import { useEffect, useRef } from 'react';
import { useThemeColors } from './theme/useThemeColors';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 中央色表的分类索引，主题变化保留同一颗粒子的运动状态。 */
  colorIndex: number;
  size: number;
  rotation: number;
  rotationV: number;
  opacity: number;
  shape: 'rect' | 'circle';
  wobblePhase: number;
  wobbleSpeed: number;
}

/** 礼花分类权重保留原来的九档，不在 Canvas 内维护另一份色表。 */
const CONFETTI_ROLES = {
  green1: '--chart-1',
  green2: '--chart-1',
  green3: '--chart-1',
  gold1: '--chart-4',
  gold2: '--chart-4',
  neutral1: '--ui-text-primary',
  neutral2: '--ui-text-primary',
  violet1: '--chart-3',
  violet2: '--chart-3',
} as const;

const MAX_PARTICLES = 900;
const SPAWN_RATE = 9;
const SPAWN_DURATION = 5000;

function createParticle(w: number, h: number): Particle {
  const scale = h / 1080;
  return {
    x: Math.random() * w,
    y: -10 * scale,
    vx: (Math.random() - 0.5) * 2 * scale,
    vy: (Math.random() * 0.5 + 0.2) * scale,
    colorIndex: Math.floor(Math.random() * Object.keys(CONFETTI_ROLES).length),
    size: (Math.random() * 6 + 3) * scale,
    rotation: Math.random() * Math.PI * 2,
    rotationV: (Math.random() - 0.5) * 0.15,
    opacity: 1,
    shape: Math.random() > 0.4 ? 'rect' : 'circle',
    wobblePhase: Math.random() * Math.PI * 2,
    wobbleSpeed: Math.random() * 0.03 + 0.01,
  };
}

/** @param color 当前主题的计算色值，不重置粒子位置或时间。 */
function drawParticle(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  color: string
) {
  if (!color) return;
  ctx.save();
  ctx.globalAlpha = p.opacity;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.fillStyle = color;
  if (p.shape === 'rect') {
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

interface ConfettiCanvasProps {
  /** 是否显示并执行一次礼花动画。 */
  active: boolean;
  /** 生成粒子的持续时间，单位毫秒。 */
  duration?: number;
  /** 动画自然结束时的原有业务回调，不由主题变化触发。 */
  onComplete?: () => void;
}

export function ConfettiCanvas({
  active,
  duration = SPAWN_DURATION,
  onComplete,
}: ConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colors = useThemeColors(canvasRef, CONFETTI_ROLES, active);
  const paletteRef = useRef<string[]>([]);
  paletteRef.current = colors ? Object.values(colors) : [];
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: Particle[] = [];
    let animId: number;
    const spawnEnd = performance.now() + duration;
    let totalSpawned = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = (now: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const scale = h / 1080;
      ctx.clearRect(0, 0, w, h);

      // spawn from top
      if (now < spawnEnd && totalSpawned < MAX_PARTICLES) {
        for (let i = 0; i < SPAWN_RATE && totalSpawned < MAX_PARTICLES; i++) {
          particles.push(createParticle(w, h));
          totalSpawned++;
        }
      }

      // update + draw
      const gravity = 0.17 * scale;
      const wobbleAmp = 1.0 * scale;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vy += gravity;
        p.vx *= 0.99;
        p.vy *= 0.99;
        p.wobblePhase += p.wobbleSpeed;
        p.x += p.vx + Math.sin(p.wobblePhase) * wobbleAmp;
        p.y += p.vy;
        p.rotation += p.rotationV;

        // fade near bottom
        if (p.y > h * 0.9) {
          p.opacity -= 0.01;
        }

        if (p.y > h + 20 * scale || p.opacity <= 0) {
          particles.splice(i, 1);
          continue;
        }

        drawParticle(ctx, p, paletteRef.current[p.colorIndex] ?? '');
      }

      if (particles.length > 0) {
        animId = requestAnimationFrame(loop);
      } else {
        onCompleteRef.current?.();
      }
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [active, duration]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="confetti-canvas"
      className="fixed inset-0 z-[10003] pointer-events-none"
      style={{ willChange: 'transform' }}
    />
  );
}
