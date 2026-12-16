import { describe, expect, it } from 'vitest';
import { isSensitiveByokCredentialField } from './providerCredentialSchema';

describe('isSensitiveByokCredentialField', () => {
  it('uses one field policy for provider keys and secret identifiers', () => {
    expect(isSensitiveByokCredentialField('apiKey')).toBe(true);
    expect(isSensitiveByokCredentialField('secretId')).toBe(true);
    expect(isSensitiveByokCredentialField('secretKey')).toBe(true);
    expect(isSensitiveByokCredentialField('appId')).toBe(false);
    expect(isSensitiveByokCredentialField('baseUrl')).toBe(false);
    expect(isSensitiveByokCredentialField('unknown')).toBe(false);
  });
});
