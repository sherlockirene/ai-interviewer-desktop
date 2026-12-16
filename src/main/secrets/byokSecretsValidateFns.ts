// Validation helpers for BYOK secret ids and values.
import { createByokSecretsError } from './byokSecretsErrors';

export const normalizeByokId = (value: string, field: string): string => {
  const trimmed = value.trim();
  if (!trimmed) {
    throw createByokSecretsError('invalid_args', `${field} is required`);
  }
  if (trimmed.length > 128) {
    throw createByokSecretsError('invalid_args', `${field} is too long`);
  }
  return trimmed;
};

export const normalizeByokSecretValue = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) {
    throw createByokSecretsError('invalid_args', 'value is required');
  }
  if (trimmed.includes('\n') || trimmed.includes('\r')) {
    throw createByokSecretsError('invalid_args', 'value must be single-line');
  }
  return trimmed;
};

export const normalizeByokCredentialField = (
  value: string
): string => normalizeByokId(value, 'field');

export const normalizeByokCredentialPayload = (
  value: Record<string, string>
): Record<string, string> => {
  if (!value || typeof value !== 'object') {
    throw createByokSecretsError('invalid_args', 'payload is required');
  }
  const payload: Record<string, string> = {};
  for (const [field, fieldValue] of Object.entries(value)) {
    const normalizedField = normalizeByokCredentialField(field);
    payload[normalizedField] = normalizeByokSecretValue(fieldValue);
  }
  if (Object.keys(payload).length === 0) {
    throw createByokSecretsError('invalid_args', 'payload is required');
  }
  return payload;
};
