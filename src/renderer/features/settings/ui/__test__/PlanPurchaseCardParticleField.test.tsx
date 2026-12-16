// 中文：验证正式套餐星场默认使用共享精灵缓存且保留原动画循环。
// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanPurchaseCardParticleField } from '../PlanPurchaseCardParticleField';

const createContext = () => ({
  setTransform: vi.fn(),
  clearRect: vi.fn(),
  createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  drawImage: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  closePath: vi.fn(),
  stroke: vi.fn(),
  globalCompositeOperation: 'source-over',
  globalAlpha: 1,
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  lineJoin: 'round',
});

describe('PlanPurchaseCardParticleField', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('默认通过共享星点缓存绘制并保留逐帧动画', () => {
    const context = createContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    );
    const requestFrame = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockReturnValue(1);

    render(
      <article data-plan-purchase-card>
        <PlanPurchaseCardParticleField variation={0} />
      </article>
    );

    expect(context.drawImage).toHaveBeenCalled();
    expect(requestFrame).toHaveBeenCalledTimes(1);
  });
});
