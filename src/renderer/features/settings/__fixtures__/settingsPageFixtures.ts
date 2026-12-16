// Test fixtures for SettingsPage stories and tests.
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { ProviderValidationState } from 'renderer/application/domain/settings/SettingsApplicationService';

/**
 * Creates initial provider validation state for tests and stories.
 * Uses Partial<Record> to avoid hard-coding provider fields.
 */
export const createProviderValidationState = (
  overrides?: Partial<Record<AiProviderId, Partial<ProviderValidationState>>>
): Partial<Record<AiProviderId, ProviderValidationState>> => {
  const state: Partial<Record<AiProviderId, ProviderValidationState>> = {};
  if (overrides) {
    for (const [providerId, value] of Object.entries(overrides)) {
      state[providerId as AiProviderId] = {
        status: 'idle',
        ...value,
      } as ProviderValidationState;
    }
  }
  return state;
};

/**
 * Creates provider last validated at timestamps for tests and stories.
 * Uses Partial<Record> to avoid hard-coding provider fields.
 */
export const createProviderLastValidatedAt = (
  overrides?: Partial<Record<AiProviderId, number | null>>
): Partial<Record<AiProviderId, number | null>> => {
  const timestamps: Partial<Record<AiProviderId, number | null>> = {};
  if (overrides) {
    for (const [providerId, value] of Object.entries(overrides)) {
      timestamps[providerId as AiProviderId] = value ?? null;
    }
  }
  return timestamps;
};

/**
 * Creates provider validated models for tests and stories.
 * Uses Partial<Record> to avoid hard-coding provider fields.
 */
export const createProviderValidatedModels = (
  overrides?: Partial<Record<AiProviderId, string[]>>
): Partial<Record<AiProviderId, string[]>> => {
  const models: Partial<Record<AiProviderId, string[]>> = {};
  if (overrides) {
    for (const [providerId, value] of Object.entries(overrides)) {
      models[providerId as AiProviderId] = value ?? [];
    }
  }
  return models;
};

/**
 * Creates provider error codes for tests and stories.
 * Uses Partial<Record> to avoid hard-coding provider fields.
 */
export const createProviderErrorCodes = (
  overrides?: Partial<Record<AiProviderId, AppErrorCode | null>>
): Partial<Record<AiProviderId, AppErrorCode | null>> => {
  const errors: Partial<Record<AiProviderId, AppErrorCode | null>> = {};
  if (overrides) {
    for (const [providerId, value] of Object.entries(overrides)) {
      errors[providerId as AiProviderId] = value ?? null;
    }
  }
  return errors;
};
