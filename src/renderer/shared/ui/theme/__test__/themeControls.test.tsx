// @vitest-environment jsdom
// 真实参数组件接入语义色后保留范围、原生语义和用户回调。
import * as React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParameterSwitch } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/ParameterSwitch';
import { ParameterStepSlider } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/ParameterStepSlider';
import { SettingsNumberInput } from 'renderer/features/settings/ui/SettingsPage/sections/behavior/ui/SettingsNumberInput';
import { ThemeScope } from '../ThemeScope';

afterEach(cleanup);

describe('主题参数控件', () => {
  it('开关使用共享操作色，不再硬编码天蓝色', () => {
    const onChange = vi.fn();
    const view = render(<ParameterSwitch label="思考" checked onChange={onChange} />);
    const input = view.getByRole('switch');
    expect(input.nextElementSibling?.getAttribute('style')).toContain('var(--ui-action');
    fireEvent.click(input);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('滑块轨道和填充都消费共享语义变量，所有节点可点击', () => {
    const onChange = vi.fn();
    const view = render(<ParameterStepSlider label="输出" value={1} max={3} valueText="4096" onChange={onChange} />);
    const styled = [...view.container.querySelectorAll('[style]')].map(node => node.getAttribute('style')).join(' ');
    expect(styled).toContain('var(--ui-control-track');
    expect(styled).toContain('var(--ui-action');
    expect(view.getAllByRole('button')).toHaveLength(4);
    fireEvent.click(view.getByRole('button', { name: '输出：3' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('主题切换保留数字草稿、越界提示与焦点，不提交非法值', () => {
    const onValueChange = vi.fn();
    const content = <SettingsNumberInput ariaLabel="容量" className="" value={8} min={1} max={16} step={1} onValueChange={onValueChange} />;
    const view = render(<ThemeScope preferences={{ mode: 'dark', accent: 'mint' }}>{content}</ThemeScope>);
    const input = view.getByRole('spinbutton') as HTMLInputElement;
    fireEvent.focus(input);
    input.focus();
    fireEvent.change(input, { target: { value: '99' } });
    view.rerender(<ThemeScope preferences={{ mode: 'light', accent: 'blue' }}>{content}</ThemeScope>);
    expect(view.getByRole('spinbutton')).toBe(input);
    expect(input.value).toBe('99');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input);
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input.value).toBe('8');
  });
});
