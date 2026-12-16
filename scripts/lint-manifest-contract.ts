// lint-manifest-contract verifies all provider manifests have required fields.
import {
  BUILTIN_AI_PROVIDER_MANIFEST_LIST,
} from '../src/shared/providers';

const REQUIRED_FIELDS = [
  'id',
  'domains',
  'sourceCapabilities',
  'runtimeDefaults',
  'validationAdapter',
  'requestPolicy',
  'errorMapper',
  'fallbackPolicy',
  'ui',
] as const;

const REQUIRED_VALIDATION_ADAPTER_FIELDS = ['validate'] as const;
const REQUIRED_REQUEST_POLICY_FIELDS = ['endpoint', 'stream'] as const;
const REQUIRED_FALLBACK_POLICY_FIELDS = ['retryable', 'fallbackToDefault'] as const;

let hasError = false;

for (const manifest of BUILTIN_AI_PROVIDER_MANIFEST_LIST) {
  const manifestId = manifest.id;

  // Check top-level required fields
  for (const field of REQUIRED_FIELDS) {
    if (!(field in manifest)) {
      console.error(
        `[manifest-contract] ${manifestId}: missing required field "${field}"`
      );
      hasError = true;
    }
  }

  // Check validationAdapter fields
  if (manifest.validationAdapter) {
    for (const field of REQUIRED_VALIDATION_ADAPTER_FIELDS) {
      if (!(field in manifest.validationAdapter)) {
        console.error(
          `[manifest-contract] ${manifestId}: validationAdapter missing required field "${field}"`
        );
        hasError = true;
      }
    }
  }

  // Check requestPolicy fields
  if (manifest.requestPolicy) {
    for (const field of REQUIRED_REQUEST_POLICY_FIELDS) {
      if (!(field in manifest.requestPolicy)) {
        console.error(
          `[manifest-contract] ${manifestId}: requestPolicy missing required field "${field}"`
        );
        hasError = true;
      }
    }
  }

  // Check fallbackPolicy fields
  if (manifest.fallbackPolicy) {
    for (const field of REQUIRED_FALLBACK_POLICY_FIELDS) {
      if (!(field in manifest.fallbackPolicy)) {
        console.error(
          `[manifest-contract] ${manifestId}: fallbackPolicy missing required field "${field}"`
        );
        hasError = true;
      }
    }
  }

  // Check errorMapper required keys
  if (manifest.errorMapper) {
    const errorMapperKeys = [401, 403, 429, 'default'] as const;
    for (const key of errorMapperKeys) {
      if (!(key in manifest.errorMapper)) {
        console.error(
          `[manifest-contract] ${manifestId}: errorMapper missing required key "${key}"`
        );
        hasError = true;
      }
    }
    if (typeof manifest.errorMapper.default !== 'function') {
      console.error(
        `[manifest-contract] ${manifestId}: errorMapper.default must be a function`
      );
      hasError = true;
    }
  }
}

if (hasError) {
  console.error('[manifest-contract] Validation failed');
  process.exit(1);
}

console.log('[manifest-contract] All manifests have required fields');
