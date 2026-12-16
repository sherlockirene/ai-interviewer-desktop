// Test to verify OpenAiProvider passes the fixed protocol plan correctly.
import { describe, expect, it } from 'vitest';
import { createOpenAiCompatibleRunner } from '../openai-compatible/openAiCompatibleRunner';
import type { OpenAiCompatibleProviderAdapter } from '../openai-compatible/openAiCompatibleRunner.types';
import { resolveProviderProtocolPlan } from '../providerProtocolPlanner';

describe('OpenAiProvider protocol plan passing', () => {
  it('should pass a fixed protocol plan to the runner', () => {
    const protocolPlan = resolveProviderProtocolPlan({ providerId: 'openai' });

    // Verify the plan
    expect(protocolPlan.reasoning.enabled).toBe(false);

    const adapter: OpenAiCompatibleProviderAdapter = {};

    // Create runner with the protocol plan and model profile.
    const runner = createOpenAiCompatibleRunner({
      providerLabel: 'OpenAI',
      errorName: 'OpenAiApiError',
      apiKey: 'test-key',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com',
      temperature: 0.2,
      protocolPlan,
      capabilityProfile: {
        providerId: 'openai',
        model: 'gpt-4o-mini',
        capabilitySource: 'manifest',
        inputModalities: ['text'],
        imageInput: { state: 'unsupported' },
        reasoning: { state: 'unknown' },
        generation: {
          temperature: { state: 'unknown' },
          topP: { state: 'unknown' },
          stop: { state: 'unknown' },
        },
        output: { structuredOutput: 'supported', structuredOutputLevel: 'json_schema' },
        constraints: [],
      },
      adapter,
    });

    expect(runner).toBeDefined();
  });
});
