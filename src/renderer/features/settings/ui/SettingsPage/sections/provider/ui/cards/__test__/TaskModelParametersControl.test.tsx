// @vitest-environment jsdom
// 中文：参数弹层只提交统一任务意图，不维护第二份参数状态。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { TaskModelParametersControl } from '../TaskModelParametersControl';
import i18n from 'i18n';

afterEach(cleanup);
const props = {
  taskType: 'interview-answer' as const, providerId: 'deepseek', bindingId: 'fixture-binding', modelId: 'fixture',
  defaultMaxOutputTokens: 8192, reasoning: { mode: 'model_default' as const },
  modelCapability: { maxOutputTokens: 65536, reasoning: { supported: true, defaultEnabled: true, efforts: ['low', 'high', 'max'] as ('low' | 'high' | 'max')[] } },
  text: SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides,
};

describe('紧凑任务参数', () => {
  it('有模型选择器的任务弹窗不重复显示模型名称', () => {
    render(<TaskModelParametersControl {...props}
      modelSelection={<select aria-label="model"><option>fixture</option></select>}
      onChange={vi.fn()} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.getAllByText('fixture')).toHaveLength(1);
  });
  it('思考预算耗尽正文额度时明确提示，保持原设置不静默改写', () => {
    const onChange = vi.fn();
    render(<TaskModelParametersControl {...props} providerId="aliyun" modelId="qwen3-8b"
      modelCapability={{ generationLimit: 'separate', maxOutputTokens: 32768,
        reasoning: { supported: true, defaultEnabled: true, maxBudgetTokens: 16384 } }}
      override={{ reasoning: { mode: 'enabled', budgetTokens: 16384 } }} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.getByText(i18n.t(
      'page.providerSettings.available.taskModelOverrides.insufficientAnswerBudget',
      { ns: 'settings', value: 1 })).tagName).toBe('OUTPUT');
    expect(onChange).not.toHaveBeenCalled();
  });
  it('继承模型默认思考时，高级区域不伪造自定义预算', () => {
    render(<TaskModelParametersControl {...props}
      providerId="aliyun" modelId="qwen3-8b"
      modelCapability={{ generationLimit: 'separate', maxOutputTokens: 32768,
        contextWindowTokens: 131072, reasoning: { supported: true,
          defaultEnabled: true, maxBudgetTokens: 16384 } }}
      onChange={vi.fn()} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.getByTestId('ai-reasoning-budget-automatic')).toBeTruthy();
    expect(document.querySelector('#ai-reasoning-budget')).toBeNull();
  });
  it('没有上下文和可执行思考预算时不显示空高级入口', () => {
    render(<TaskModelParametersControl {...props} onChange={vi.fn()} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.queryByText(i18n.t('page.providerSettings.available.taskParameters.advanced', { ns: 'settings' }))).toBeNull();
  });
  it('思考预算节点受总生成上限约束，模型默认不显示全局思考预算', () => {
    render(
      <TaskModelParametersControl
        {...props}
        providerId="aliyun"
        modelId="qwen3-8b"
        modelCapability={{
          generationLimit: 'separate',
          maxOutputTokens: 32768,
          contextWindowTokens: 131072,
          reasoning: {
            supported: true,
            defaultEnabled: true,
            maxBudgetTokens: 16384,
          },
        }}
        reasoning={{ mode: 'enabled', budgetTokens: 8192 }}
        override={{
          maxOutputTokens: 8192,
          reasoning: { mode: 'model_default' },
        }}
        onChange={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));

    expect(screen.getByTestId('ai-reasoning-budget-automatic').textContent).toContain(
      'Model default'
    );
    expect(document.querySelector('#ai-reasoning-budget')).toBeNull();
  });
  it('任务切换开关保留继承的强度，固定开启摘要包含实际档位', () => {
    const onChange = vi.fn();
    const { rerender } = render(<TaskModelParametersControl {...props} reasoning={{ mode: 'enabled', effort: 'high' }} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    fireEvent.click(screen.getByRole('radio', { name: i18n.t('page.providerSettings.available.taskParameters.custom', { ns: 'settings' }) }));
    rerender(<TaskModelParametersControl {...props} override={{ reasoning: { mode: 'enabled', effort: 'high' } }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch', { name: i18n.t('page.providerSettings.available.taskParameters.reasoning', { ns: 'settings' }) }));
    expect(onChange).toHaveBeenLastCalledWith({ reasoning: { mode: 'disabled', effort: 'high' } });
    rerender(<TaskModelParametersControl {...props} override={{ reasoning: { mode: 'enabled', effort: 'high' } }} modelCapability={{ ...props.modelCapability, reasoning: { ...props.modelCapability.reasoning, control: 'fixed_on' } }} onChange={onChange} />);
    expect(screen.getByTestId('ai-task-parameters-summary').textContent).toContain(i18n.t('page.providerSettings.available.taskParameters.high', { ns: 'settings' }));
  });
  it('固定开启可单独恢复思考继承，未知能力保留偏好并提示未应用', () => {
    const onChange = vi.fn();
    const override = { maxOutputTokens: 4096, reasoning: { mode: 'enabled' as const, effort: 'high' as const } };
    const { rerender } = render(<TaskModelParametersControl {...props} override={override} modelCapability={{ ...props.modelCapability, reasoning: { ...props.modelCapability.reasoning, control: 'fixed_on' } }} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    fireEvent.click(screen.getByTestId('reasoning-mode-inherit'));
    expect(onChange).toHaveBeenLastCalledWith({ maxOutputTokens: 4096 });
    rerender(<TaskModelParametersControl {...props} override={override} providerId="custom-provider" modelCapability={undefined} onChange={onChange} />);
    expect(screen.getByTestId('ai-task-parameters-unapplied')).toBeTruthy();
    expect(screen.queryByTestId('reasoning-mode-enabled')).toBeNull();
  });
  it('默认只显示摘要，弹层展示真实档位并保留其他任务参数', () => {
    const onChange = vi.fn();
    render(<TaskModelParametersControl {...props} override={{ maxOutputTokens: 4096 }} onChange={onChange} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('slider', { name: i18n.t('page.providerSettings.available.taskParameters.effort', { ns: 'settings' }) }).closest('details')).toBeNull();
    expect(screen.queryByTestId('reasoning-effort-medium')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${i18n.t('page.providerSettings.available.taskParameters.effort', { ns: 'settings' })}：${i18n.t('page.providerSettings.available.taskParameters.high', { ns: 'settings' })}` }));
    expect(onChange).toHaveBeenLastCalledWith({ maxOutputTokens: 4096, reasoning: { mode: 'enabled', effort: 'high' } });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('固定开启仍可选强度，未知能力不显示思考操作', () => {
    const onChange = vi.fn();
    const { rerender } = render(<TaskModelParametersControl {...props} modelCapability={{ ...props.modelCapability, reasoning: { ...props.modelCapability.reasoning, control: 'fixed_on' } }} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    expect(screen.queryByTestId('reasoning-mode-disabled')).toBeNull();
    expect(screen.getByRole('button', { name: `${i18n.t('page.providerSettings.available.taskParameters.effort', { ns: 'settings' })}：${i18n.t('page.providerSettings.available.taskParameters.max', { ns: 'settings' })}` })).toBeTruthy();
    rerender(<TaskModelParametersControl {...props} providerId="custom-provider" modelCapability={undefined} onChange={onChange} />);
    expect(screen.queryByRole('slider', { name: i18n.t('page.providerSettings.available.taskParameters.effort', { ns: 'settings' }) })).toBeNull();
    expect(screen.queryByTestId('reasoning-mode-enabled')).toBeNull();
  });
});
