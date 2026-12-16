import { describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveEffectiveAiBinding } from '../effectiveAiFallback';
import { resolveAiTaskExecutionPolicyFromSettings } from '../resolveAiTaskExecutionPolicyFromSettings';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';

const original = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'o', modelId: 'gemma3', validation: 'valid' });
const backup = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'd', modelId: 'deepseek-chat', validation: 'valid' });
const snapshot = { capabilityBindingsById: { [original.bindingId]: original, [backup.bindingId]: backup }, capabilitySelectionByDomain: { ai: { domain: 'ai' as const, bindingId: original.bindingId } }, availableProvidersByDomain: { ai: ['ollama', 'deepseek'], embedding: [], stt: [], ocr: [], tts: [] }, providerConfigs: { ollama: { baseUrl: 'http://localhost:11434' }, deepseek: { baseUrl: 'https://api.deepseek.com' } }, capabilityFallbackEnabled: true, capabilityFallbackCloudAllowed: true };

describe('effective AI binding', () => {
  it('首选失效时可使用已验证的备用服务，无需后台探测备用服务', () => {
    const result = resolveEffectiveAiBinding({ snapshot, taskType: 'interview-answer', health: binding => binding.bindingId === original.bindingId ? 'unavailable' : 'unknown' });
    expect(result).toMatchObject({ status: 'available', binding: backup, fallback: true });
    expect(snapshot.capabilitySelectionByDomain.ai.bindingId).toBe(original.bindingId);
  });
  it('routes a new request to a healthy permitted backup without altering the saved preference', () => {
    const result = resolveEffectiveAiBinding({ snapshot, taskType: 'interview-answer', health: binding => binding.bindingId === original.bindingId ? 'unavailable' : 'healthy' });
    expect(result).toMatchObject({ status: 'available', binding: backup, fallback: true });
    expect(snapshot.capabilitySelectionByDomain.ai.bindingId).toBe(original.bindingId);
  });
  it('freezes the actual healthy fallback in the request policy', () => {
    const now = Date.now();
    capabilityHealthRegistry.record(JSON.stringify([original.bindingId, original.modelId, snapshot.providerConfigs.ollama.baseUrl]), 'unavailable', 'service_unavailable', now);
    capabilityHealthRegistry.record(JSON.stringify([backup.bindingId, backup.modelId, snapshot.providerConfigs.deepseek.baseUrl]), 'healthy', null, now);
    const onFallback = vi.fn();
    const policy = resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer', snapshot, onFallback });
    expect(onFallback).toHaveBeenCalledWith(original, backup);
    expect(policy.selectionSnapshot?.binding.providerId).toBe('deepseek');
    expect(snapshot.capabilitySelectionByDomain.ai.bindingId).toBe(original.bindingId);
  });
  it('uses the selected model identity when reading preferred health', () => {
    const model = 'gemma3:latest';
    const unique = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'unique', modelId: 'gemma3', validation: 'valid' });
    const withSelectedModel = { ...snapshot, capabilityBindingsById: { [unique.bindingId]: unique, [backup.bindingId]: backup }, capabilitySelectionByDomain: { ai: { domain: 'ai' as const, bindingId: unique.bindingId, modelId: model } } };
    const now = Date.now();
    capabilityHealthRegistry.record(JSON.stringify([unique.bindingId, model, snapshot.providerConfigs.ollama.baseUrl]), 'unavailable', 'service_unavailable', now);
    capabilityHealthRegistry.record(JSON.stringify([backup.bindingId, backup.modelId, snapshot.providerConfigs.deepseek.baseUrl]), 'healthy', null, now);
    const policy = resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer', snapshot: withSelectedModel, onFallback: vi.fn() });
    expect(policy.selectionSnapshot?.binding.providerId).toBe('deepseek');
  });
  it('treats a definitively invalid selected binding as unavailable', () => {
    const result = resolveEffectiveAiBinding({ snapshot: { ...snapshot, capabilityBindingsById: { [original.bindingId]: { ...original, validation: 'invalid', validationReason: 'validation_failed' }, [backup.bindingId]: backup } }, taskType: 'interview-answer', health: () => 'unknown' });
    expect(result).toMatchObject({ status: 'available', binding: backup, fallback: true });
  });
  it('requires consent for local to cloud routing', () => {
    const result = resolveEffectiveAiBinding({ snapshot: { ...snapshot, capabilityFallbackCloudAllowed: false }, taskType: 'interview-answer', health: binding => binding.bindingId === original.bindingId ? 'unavailable' : 'healthy' });
    expect(result.status).toBe('consent_required');
  });
  it('does not switch when disabled', () => {
    const result = resolveEffectiveAiBinding({ snapshot: { ...snapshot, capabilityFallbackEnabled: false }, taskType: 'interview-answer', health: () => 'unavailable' });
    expect(result).toEqual({ status: 'unavailable', reason: 'automatic_disabled' });
  });
});
