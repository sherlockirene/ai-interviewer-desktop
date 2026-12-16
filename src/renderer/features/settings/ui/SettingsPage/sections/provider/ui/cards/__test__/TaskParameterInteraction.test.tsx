// @vitest-environment jsdom
// 中文：正式参数编辑的控件语义、真实能力和历史设置保护。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { TokenBudgetControl } from '../TokenBudgetControl';
import { TaskModelParametersControl } from '../TaskModelParametersControl';
import i18n from 'i18n';

afterEach(cleanup);
const tr = (key: string) => i18n.t(`page.providerSettings.available.taskParameters.${key}`, { ns: 'settings' });
const props = {
  taskType: 'interview-answer' as const, providerId: 'deepseek', bindingId: 'fixture', modelId: 'deepseek-flash', defaultMaxOutputTokens: 8192,
  reasoning: { mode: 'enabled' as const, effort: 'high' as const },
  modelCapability: { contextWindowTokens: 1048576, maxOutputTokens: 393216, reasoning: { supported: true, defaultEnabled: true, defaultEffort: 'high' as const, efforts: ['low', 'high', 'max'] as ('low' | 'high' | 'max')[] } },
  text: SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides,
};
describe('正式任务参数语义', () => {
  it('互斥模型选择强度清除预算，选择预算清除强度，复用同一任务保存动作', () => {
    const onChange = vi.fn();
    const fixture = { ...props, providerId: 'aliyun', modelId: 'qwen3.8-flash',
      modelCapability: { generationLimit: 'total' as const, maxOutputTokens: 32768,
        reasoning: { supported: true, defaultEnabled: true, maxBudgetTokens: 16384 } } };
    const { rerender } = render(<TaskModelParametersControl {...fixture}
      override={{ reasoning: { mode: 'enabled', budgetTokens: 4096 } }} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.getByRole('slider', { name: tr('effort') }).getAttribute('aria-valuetext')).toBe(tr('budgetControlledEffort'));
    fireEvent.click(screen.getByRole('button', { name: `${tr('effort')}：${tr('medium')}` }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'enabled', effort: 'medium' } });
    rerender(<TaskModelParametersControl {...fixture}
      override={{ reasoning: { mode: 'enabled', effort: 'medium' } }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: `${tr('budget')}：4096` }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'enabled', budgetTokens: 4096 } });
  });
  it('任务继承自定义最高强度时节点位置与有效值一致，打开不产生覆盖', () => {
    const onChange = vi.fn();
    render(<TaskModelParametersControl {...props}
      reasoning={{ mode: 'enabled', effort: 'max' }} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    const slider = screen.getByRole('slider', { name: tr('effort') });
    expect(slider.getAttribute('aria-valuetext')).toBe(tr('max'));
    expect((slider as HTMLInputElement).value).toBe('3');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: `${tr('effort')}：${tr('low')}` }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'enabled', effort: 'low' } });
  });
  it('模型默认不显示遗留自定义强度，滑块恢复默认不保留失效预算', () => {
    const onChange = vi.fn();
    render(<TaskModelParametersControl {...props}
      override={{ reasoning: { mode: 'model_default', effort: 'max', budgetTokens: 16384 } }}
      onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    const slider = screen.getByRole('slider', { name: tr('effort') });
    expect(slider.getAttribute('aria-valuetext')).toBe(tr('high'));
    expect((slider as HTMLInputElement).value).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: `${tr('effort')}：${tr('low')}` }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'enabled', effort: 'low' } });
  });
  it('单层弹窗不折叠，继承来源用中性单选组，自定义用开关和真实强度节点', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(<TaskModelParametersControl {...props} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(container.querySelector('details')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: tr('custom') }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'enabled', effort: 'high' } });
    rerender(<TaskModelParametersControl {...props} override={{ reasoning: { mode: 'enabled', effort: 'high' } }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch', { name: tr('reasoning') }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'disabled', effort: 'high' } });
    const effort = screen.getByRole('slider', { name: tr('effort') });
    expect(effort.getAttribute('aria-valuetext')).toContain(tr('high'));
    expect(screen.queryByRole('button', { name: `${tr('effort')}：${tr('medium')}` })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${tr('effort')}：${tr('max')}` }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'enabled', effort: 'max' } });
  });
  it('上下文开关关闭代表自动，开启才显示范围滑块，关闭仅移除窗口覆盖', () => {
    const onChange = vi.fn();
    const { rerender } = render(<TaskModelParametersControl {...props} override={{ maxOutputTokens: 4096 }} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.queryByRole('slider', { name: tr('customWindow') })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: tr('customWindow') }));
    expect(onChange).toHaveBeenLastCalledWith({ maxOutputTokens: 4096, contextWindowTokens: 1048576 });
    rerender(<TaskModelParametersControl {...props} override={{ maxOutputTokens: 4096, contextWindowTokens: 131072 }} onChange={onChange} />);
    expect(screen.getByRole('slider', { name: tr('customWindow') })).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: tr('customWindow') }));
    expect(onChange).toHaveBeenLastCalledWith({ maxOutputTokens: 4096 });
  });
  it('历史非档位值保持准确显示和独立节点，只有显式点击才提交', () => {
    const onChange = vi.fn();
    render(<TokenBudgetControl label="Generation" value={12345} range={{ min: 1, max: 32768 }} onChange={onChange} />);
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain('12345');
    expect(screen.getByRole('button', { name: 'Generation：12345' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Generation：1' })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Generation：8192' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(8192);
  });
  it('未知范围不生成数值操作；全局快捷档位不冒充模型上限', () => {
    const onChange = vi.fn();
    const { rerender } = render(<TokenBudgetControl label="Generation" value={8192} range={{ min: 1 }} onChange={onChange} />);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    rerender(<TokenBudgetControl label="Default" id="ai-default-generation-limit" value={8192} range={{ min: 1 }} onChange={onChange} />);
    expect(screen.getByRole('slider')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Default：16384' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(16384);
  });
});
