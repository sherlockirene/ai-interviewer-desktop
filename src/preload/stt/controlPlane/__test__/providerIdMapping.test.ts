import { describe, expect, it } from 'vitest';

import {
  TENCENT_BILLING_PROVIDER_ID,
  TENCENT_RUNTIME_PROVIDER_ID,
} from '../types';

describe('Tencent STT provider ID mapping', () => {
  it('distinguishes the settings/runtime ID from the billing ID', () => {
    expect(TENCENT_RUNTIME_PROVIDER_ID).toBe('tencent-asr');
    expect(TENCENT_BILLING_PROVIDER_ID).toBe('real-tencent-asr');
  });
});
