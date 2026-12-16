// 中文：按冻结请求身份记录真实执行得到的服务健康。
import type { AiTextTaskInput } from 'lib/ai/types';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import { capabilityHealthRegistry } from './capabilityHealthRegistry';

/** 只记录服务级失败；取消与未知错误不会推断服务不可用。 */
export function recordAiRequestHealth(input: AiTextTaskInput, error: unknown, now = Date.now()): void {
  if (typeof input === 'string') return;
  const snapshot = input.selectionSnapshot;
  const binding = snapshot?.binding;
  if (!binding?.modelId) return;
  const baseUrl = snapshot?.baseUrl ?? resolveBuiltinAiProviderManifest(binding.providerId)?.runtimeDefaults?.baseUrl;
  if (!baseUrl) return;
  const key = JSON.stringify([binding.bindingId, binding.modelId, baseUrl]);
  if (!error) {
    capabilityHealthRegistry.record(key, 'healthy', null, now);
    return;
  }
  if (typeof error !== 'object' || error === null) return;
  const details = error as { code?: string; reason?: string; cancelReason?: string; aiTaskPhase?: string };
  if (details.cancelReason || details.reason === 'cancelled' || (details.aiTaskPhase && details.aiTaskPhase !== 'provider')) return;
  if (!['retryable', 'timeout', 'provider_not_configured', 'permission_denied'].includes(details.code ?? '')) return;
  capabilityHealthRegistry.record(key, 'unavailable', details.reason ?? details.code ?? null, now);
}
