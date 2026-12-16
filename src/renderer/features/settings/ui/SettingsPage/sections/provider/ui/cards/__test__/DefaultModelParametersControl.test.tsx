// @vitest-environment jsdom
// 中文：默认编辑器必须展示公共策略结果，不改写用户的全局偏好。
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { DefaultModelParametersControl } from '../DefaultModelParametersControl';

afterEach(cleanup);
/** 中文：统一文案查询，测试不依赖当前语言。 */
const tr = (key: string, values?: Record<string, number>) =>
  i18n.t(`page.providerSettings.available.taskModelOverrides.${key}`, { ns: 'settings', ...values });
/** 中文：已确认的分离式协议，模型上限大于用户当前总额度。 */
const modelCapability = {
  generationLimit: 'separate' as const, contextWindowTokens: 131072,
  maxOutputTokens: 32768,
  reasoning: { supported: true, defaultEnabled: true, maxBudgetTokens: 16384 },
};
const profile = resolveModelCapabilityProfile({ providerId: 'aliyun', model: 'qwen3-8b',
  modelCapabilities: { 'qwen3-8b': modelCapability } });

describe('默认参数有效额度', () => {
  it('未知协议不把全局意图冒充已经生效的模型额度', () => {
    render(<DefaultModelParametersControl
      profile={resolveModelCapabilityProfile({ providerId: 'unknown', model: 'unknown' })}
      modelId="unknown" maxOutputTokens={8192} />);
    fireEvent.click(screen.getByTestId('ai-default-parameters-summary'));
    expect(screen.queryByText(tr('effectiveBudget'), { exact: false })).toBeNull();
    expect(screen.getByText(tr('unsupportedBudget'))).toBeTruthy();
  });
  it('历史过量思考预算只展示有效值与正文余额，控件不越总额度且不静默保存', () => {
    const onReasoningChange = vi.fn();
    render(<DefaultModelParametersControl profile={profile} modelCapability={modelCapability}
      modelId="qwen3-8b" maxOutputTokens={8192}
      reasoning={{ mode: 'enabled', budgetTokens: 16384 }}
      onReasoningChange={onReasoningChange} />);
    fireEvent.click(screen.getByTestId('ai-default-parameters-summary'));
    const budget = document.querySelector('#ai-reasoning-budget') as HTMLElement;
    expect(within(budget).getByRole('slider').getAttribute('aria-valuetext')).toBe('8191');
    expect(within(budget).queryByRole('button', { name: /：16384$/ })).toBeNull();
    expect(screen.getByText(tr('answerBudget', { value: 1 }), { exact: false })).toBeTruthy();
    expect(screen.getByText(tr('insufficientAnswerBudget', { value: 1 })).tagName).toBe('OUTPUT');
    expect(onReasoningChange).not.toHaveBeenCalled();
    fireEvent.click(within(budget).getByRole('button', { name: /：4096$/ }));
    expect(onReasoningChange).toHaveBeenCalledExactlyOnceWith({ mode: 'enabled', budgetTokens: 4096 });
  });
  it('默认预算自动分配的正文额度可见，正常配置不出现不足警告', () => {
    render(<DefaultModelParametersControl profile={profile} modelCapability={modelCapability}
      modelId="qwen3-8b" maxOutputTokens={8192} reasoning={{ mode: 'model_default' }} />);
    fireEvent.click(screen.getByTestId('ai-default-parameters-summary'));
    expect(screen.getByText(tr('answerBudget', { value: 4096 }), { exact: false })).toBeTruthy();
    expect(screen.queryByText(tr('insufficientAnswerBudget', { value: 1 }))).toBeNull();
    expect(document.querySelector('#ai-reasoning-budget')).toBeNull();
  });
});
