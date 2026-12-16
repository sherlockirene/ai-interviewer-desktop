// Mask helpers for BYOK credential summary display text.
import { resolveDefaultRevealField } from 'shared/secrets/providerCredentialSchema';

const maskValue = (value: string): string => {
  const normalized = value.trim();
  if (!normalized) {
    return '****';
  }
  return `****${normalized.slice(-4)}`;
};

// 中文注释：按 provider 选择用于展示的字段，始终只输出脱敏片段。
export const buildCredentialDisplayMask = (input: {
  providerId: string;
  payload: Record<string, string>;
}): string => {
  if (input.providerId === 'tencent-asr') {
    return maskValue(input.payload.secretId ?? '');
  }
  if (input.providerId === 'openai') {
    return maskValue(input.payload.apiKey ?? '');
  }
  const field = resolveDefaultRevealField(input.providerId, input.payload);
  return maskValue(input.payload[field] ?? '');
};
