// 中文：设置动作到公共策略冻结的真实任务参数隔离回归。
import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { DEFAULT_SETTINGS } from '../settingsStoreDefaults';
import { createAiSettingsActions } from '../actions/aiSettingsActions';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { createMigrateSettingsSnapshot } from '../settingsStoreDefaults.migration';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';

const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'a', modelId: 'deepseek-flash', validation: 'valid' });

describe('任务模型参数唯一设置来源', () => {
  it.each(SUPPORTED_AI_TASK_TYPES)('%s 持久化后仍按凭据与来源隔离，切回原绑定恢复完整偏好', taskType => {
    const other = createCapabilityBinding({ ...binding, credentialId: 'b' });
    const server = createCapabilityBinding({ ...binding, source: 'server', credentialId: undefined, secretsProfileId: undefined });
    /** 中文：三条正式绑定提供相同模型能力，不能由共享名称串用参数。 */
    const capabilities = { 'deepseek-flash': { generationLimit: 'total' as const, reasoning: { supported: true, defaultEnabled: false, efforts: ['low', 'high', 'max'] as ('low' | 'high' | 'max')[] } } };
    const saved = createMigrateSettingsSnapshot(DEFAULT_SETTINGS)({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: { [binding.bindingId]: binding, [other.bindingId]: other, [server.bindingId]: server },
      capabilitySelectionByDomain: { ai: { domain: 'ai' as const, bindingId: binding.bindingId, modelId: binding.modelId } },
      aiModelCapabilitiesBySource: { deepseek: { server: capabilities, byok: {
        [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'a' })]: capabilities,
        [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'b' })]: capabilities,
      } } },
      aiTaskParameterConfig: { [binding.bindingId]: { 'deepseek-flash': { [taskType]: { maxOutputTokens: 1024, reasoning: { mode: 'enabled', effort: 'high' } } } } },
    });
    for (const selected of [binding, other, server, binding]) {
      const result = resolveAiTaskExecutionPolicyFromSettings({ taskType, snapshot: { ...saved, capabilitySelectionByTask: { [taskType]: { domain: 'ai', bindingId: selected.bindingId, modelId: selected.modelId } } } });
      expect(result.selectionSnapshot?.binding.bindingId).toBe(selected.bindingId);
      expect(result.resourcePolicy.maxOutputTokens).toBe(selected === binding ? 1024 : 8192);
      expect(result.selectionSnapshot?.reasoning).toEqual(selected === binding ? { enabled: true, effort: 'high' } : { enabled: false });
    }
  });
  it('旧模型开关及预算只迁移到实际任务绑定，重载幂等且删除旧字段', () => {
    const migrate = createMigrateSettingsSnapshot(DEFAULT_SETTINGS);
    const raw = { ...DEFAULT_SETTINGS, capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { ai: { domain: 'ai' as const, bindingId: binding.bindingId, modelId: binding.modelId } }, aiReasoningEnabledByProviderModel: { deepseek: { 'deepseek-flash': false } }, aiTaskResourceConfig: { deepseek: { 'deepseek-flash': { 'interview-answer': { maxOutputTokens: 500 } } } } };
    const next = migrate(raw);
    expect(next).not.toHaveProperty('aiReasoningEnabledByProviderModel');
    expect(next).not.toHaveProperty('aiTaskResourceConfig');
    expect(next.aiTaskParameterConfig[binding.bindingId]?.['deepseek-flash']?.['interview-answer']).toMatchObject({ maxOutputTokens: 500, reasoning: { mode: 'disabled' } });
    expect(migrate(next).aiTaskParameterConfig).toEqual(next.aiTaskParameterConfig);
  });
  it('QA 修改强度不影响其他任务，冻结后不随后续设置变化', () => {
    let state = { ...DEFAULT_SETTINGS, capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { ai: { domain: 'ai' as const, bindingId: binding.bindingId, modelId: binding.modelId } }, aiModelCapabilitiesBySource: { deepseek: { byok: { [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'a' })]: { 'deepseek-flash': { reasoning: { supported: true, control: 'toggle' as const, defaultEnabled: false, efforts: ['low', 'high', 'max'] as ('low' | 'high' | 'max')[] }, generationLimit: 'total' as const } } } } } };
    const actions = createAiSettingsActions((update: unknown) => {
      state = { ...state, ...(typeof update === 'function' ? update(state) : update) };
    });
    actions.setAiTaskParameterOverride(binding.bindingId, 'deepseek-flash', 'interview-answer', { reasoning: { mode: 'enabled', effort: 'high' } });
    const qa = resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer', snapshot: state });
    const review = resolveAiTaskExecutionPolicyFromSettings({ taskType: 'replay-card-review', snapshot: state });
    expect(qa.selectionSnapshot?.reasoning).toEqual({ enabled: true, effort: 'high' });
    expect(review.selectionSnapshot?.reasoning?.enabled).not.toBe(true);
    actions.setAiTaskParameterOverride(binding.bindingId, 'deepseek-flash', 'interview-answer', { reasoning: { mode: 'disabled' } });
    expect(qa.selectionSnapshot?.reasoning).toEqual({ enabled: true, effort: 'high' });
    expect(Object.isFrozen(qa.selectionSnapshot?.reasoning)).toBe(true);
    expect(resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer', snapshot: state }).selectionSnapshot?.reasoning).toEqual({ enabled: false });
  });

  it('相同 Provider 和模型的另一凭据或 Server 不读取原 Binding 的参数', () => {
    const other = createCapabilityBinding({ ...binding, credentialId: 'b' });
    const server = createCapabilityBinding({ ...binding, source: 'server', credentialId: undefined, secretsProfileId: undefined });
    for (const selected of [binding, other, server]) {
      const state = { ...DEFAULT_SETTINGS, capabilityBindingsById: { [selected.bindingId]: selected }, capabilitySelectionByDomain: { ai: { domain: 'ai' as const, bindingId: selected.bindingId, modelId: 'deepseek-flash' } }, aiTaskParameterConfig: { [binding.bindingId]: { 'deepseek-flash': { 'interview-answer': { maxOutputTokens: 100, reasoning: { mode: 'enabled' as const, effort: 'high' as const } } } } } };
      const result = resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer', snapshot: state });
      expect(result.resourcePolicy.maxOutputTokens).toBe(selected === binding ? 100 : 8192);
      if (selected !== binding) expect(result.selectionSnapshot?.reasoning?.effort).toBeUndefined();
    }
  });
});
