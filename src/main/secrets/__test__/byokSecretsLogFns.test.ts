// Unit tests for BYOK log metadata redaction helpers.
import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import { describe, expect, it } from 'vitest';
import { logByokOperationFailed, logByokOperationOk, redactByokLogMeta } from '../byokSecretsLogFns';

describe('byokSecretsLogFns', () => {
  it('redacts sensitive field names in metadata recursively', () => {
    const result = redactByokLogMeta({
      providerId: 'openai',
      apiKey: 'sk-live',
      nested: {
        secretToken: 'abc',
        label: 'safe',
      },
    });
    expect(result).toEqual({
      providerId: 'openai',
      apiKey: '[REDACTED]',
      nested: {
        secretToken: '[REDACTED]',
        label: 'safe',
      },
    });
  });

  it('logs redacted metadata on success and failure', () => {
    const logger = createMockLogger();
    logByokOperationOk(logger, {
      op: 'test',
      providerId: 'openai',
      credential: 'plain',
    });
    logByokOperationFailed(
      logger,
      {
        op: 'test',
        token: 'plain',
      },
      new Error('boom')
    );
    const mergedLogs = [...logger.info.mock.calls, ...logger.warn.mock.calls]
      .map(call => JSON.stringify(call))
      .join('|');
    expect(mergedLogs).not.toContain('plain');
    expect(mergedLogs).toContain('[REDACTED]');
  });

  it('suppresses high-frequency read success logs in ipc layer', () => {
    const logger = createMockLogger();
    logByokOperationOk(
      logger,
      { op: 'listCredentialSummaries', providerId: 'ollama', profileId: 'default' },
      'ipc'
    );
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('downgrades reveal not_found to expected-miss info', () => {
    const logger = createMockLogger();
    logByokOperationFailed(
      logger,
      {
        op: 'revealCredentialField',
        providerId: 'tencent-asr',
        credentialId: 'default',
      },
      { code: 'not_found', message: 'missing' },
      'main'
    );
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      '[byok-secrets] operation expected-miss',
      expect.objectContaining({
        errCode: 'not_found',
        ok: false,
      })
    );
  });
});
