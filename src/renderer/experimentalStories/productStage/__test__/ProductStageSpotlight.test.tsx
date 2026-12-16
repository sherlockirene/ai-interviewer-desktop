// @vitest-environment jsdom
// 中文：焦点遮罩围绕真实产品目标留窗，并且不拦截用户输入。
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProductStageSpotlight } from '../ProductStageSpotlight';

describe('ProductStageSpotlight', () => {
  afterEach(() => cleanup());

  it('leaves an exact, borderless window over the current target and never blocks input', () => {
    render(
      <ProductStageSpotlight
        rect={{ x: 300, y: 200, width: 400, height: 250 }}
      />
    );

    const spotlight = screen.getByTestId('marketing-guide-spotlight');
    const regions = spotlight.querySelectorAll('[data-mask-region]');
    expect(regions).toHaveLength(4);
    expect(spotlight.querySelector('[data-target-frame]')).toBeNull();
    expect(regions[0].getAttribute('style')).toContain('height: 200px');
    expect(regions[1].getAttribute('style')).toContain('width: 300px');
    expect(spotlight.getAttribute('aria-hidden')).toBe('true');
    expect(spotlight.getAttribute('data-pointer-events')).toBe('none');
  });

  it('removes the spotlight when there is no guided target', () => {
    const { container } = render(<ProductStageSpotlight rect={null} />);
    expect(container.querySelector('[data-testid="marketing-guide-spotlight"]')).toBeNull();
  });
});
