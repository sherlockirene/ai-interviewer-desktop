// Unit tests for provider error mapping semantics.
import { describe, expect, it } from 'vitest';

import { mapOllamaError } from 'lib/ai/providers/providerErrorMapper';

describe('providerErrorMapper', () => {
  it('maps ollama embedding-only model generate failure to provider_not_configured reason', () => {
    const error = Object.assign(
      new Error('{"error":"\\"embeddinggemma:latest\\" does not support generate"}'),
      {
        name: 'OllamaApiError',
        status: 400,
      }
    );

    expect(mapOllamaError(error)).toEqual({
      code: 'provider_not_configured',
      reason: 'ollama_model_not_chat_capable',
    });
  });

  it('maps TypeError "Failed to fetch" to ollama_connection_refused', () => {
    const error = new TypeError('Failed to fetch');
    expect(mapOllamaError(error)).toEqual({
      code: 'provider_not_configured',
      reason: 'ollama_connection_refused',
    });
  });

  it('maps ECONNREFUSED to ollama_connection_refused', () => {
    const error = Object.assign(
      new Error('connect ECONNREFUSED 127.0.0.1:11434'),
      { name: 'Error' }
    );
    expect(mapOllamaError(error)).toEqual({
      code: 'provider_not_configured',
      reason: 'ollama_connection_refused',
    });
  });

  it('preserves non-network errors as retryable', () => {
    const error = new Error('some random error');
    expect(mapOllamaError(error)).toEqual({ code: 'retryable' });
  });
});
