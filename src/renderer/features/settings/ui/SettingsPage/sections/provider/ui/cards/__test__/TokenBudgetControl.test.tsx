// @vitest-environment jsdom
// 中文：档位控件不维护草稿；范围、准确展示、外部切换和显式提交的回归。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TokenBudgetControl } from '../TokenBudgetControl';
afterEach(cleanup);
describe('TokenBudgetControl', () => {
  it('全局档位不假装模型上限，不再提供精确输入', () => {
    const onChange = vi.fn();
    render(<TokenBudgetControl id="ai-default-generation-limit" label="Default" range={{ min: 1 }} value={8192} onChange={onChange} />);
    expect(screen.queryByRole('spinbutton')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Default：16384' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(16384);
  });
  it('大范围最多八个节点，保留实际模型终点和旧值', () => {
    const onChange = vi.fn();
    render(<TokenBudgetControl label="Output" range={{ min: 1, max: 393216 }} value={12345} onChange={onChange} />);
    const slider = screen.getByRole('slider');
    expect(Number(slider.getAttribute('max'))).toBeLessThanOrEqual(7);
    expect(slider.getAttribute('aria-valuetext')).toBe('12345');
    fireEvent.change(slider, { target: { value: slider.getAttribute('max') } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(393216);
  });
  it('未知上限不伪造数值操作', () => {
    const onChange = vi.fn();
    render(<TokenBudgetControl label="Output" range={{ min: 1 }} value={1024} onChange={onChange} />);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
  it('范围无解明确提示，不能展示非法节点', () => {
    render(<TokenBudgetControl label="Window" range={{ min: 2305, max: 1024 }} onChange={vi.fn()} />);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByText(/没有可用的自定义范围|No custom range/)).toBeTruthy();
  });
  it('上层切换值立即更新，无草稿或重复保存', () => {
    const onChange = vi.fn();
    const { rerender } = render(<TokenBudgetControl label="Output" range={{ min: 1, max: 8192 }} value={1024} onChange={onChange} />);
    rerender(<TokenBudgetControl label="Output" range={{ min: 1, max: 8192 }} value={2048} onChange={onChange} />);
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('2048');
    fireEvent.click(screen.getByRole('button', { name: 'Output：2048' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
