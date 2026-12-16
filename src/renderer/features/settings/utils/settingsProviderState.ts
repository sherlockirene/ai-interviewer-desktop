import type { SettingsProviderState } from 'renderer/application/domain/settings/SettingsApplicationService';
import type { AppErrorCode } from 'shared/appError';
// Settings provider defaults and display mappings for validation states.
import { buildAiProviderRecord } from 'shared/providers';

export const INITIAL_VALIDATION_STATE: SettingsProviderState['validation'] =
  buildAiProviderRecord(() => ({ status: 'idle' }));

export const PROVIDER_ERROR_TEXT: Record<AppErrorCode, string> = {
  invalid_ai_result: 'Service returned an invalid result.',
  provider_not_configured: 'Missing or invalid API key.',
  provider_source_not_selected: 'Provider source not selected.',
  retryable: 'Service unavailable.',
  timeout: 'Request timeout.',
  fatal: 'Unexpected error.',
  permission_denied: 'Permission denied.',
  credential_storage_unavailable: 'System credential storage is unavailable.',
  credential_save_failed: 'Credential could not be saved.',
};
