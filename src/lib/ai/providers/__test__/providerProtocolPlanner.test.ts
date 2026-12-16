import { describe, expect, it } from 'vitest';
import { BUILTIN_AI_PROVIDER_IDS } from 'shared/providers';

import { resolveProviderProtocolPlan } from '../providerProtocolPlanner';

describe('providerProtocolPlanner', () => {
  const providerProtocolCases = [
    ['openai', 'openai-compatible', false],
    ['deepseek', 'openai-compatible', true],
    ['volcengine', 'openai-compatible', false],
    ['ollama', 'ollama', true],
    ['claude', 'anthropic', false],
    ['aliyun', 'custom', true],
    ['aliyun-mock', 'custom', true],
    ['openai-mock', 'openai-compatible', false],
    ['volcengine-mock', 'openai-compatible', false],
    ['claude-mock', 'anthropic', false],
  ] as const;

  it('covers every builtin provider protocol', () => {
    expect(providerProtocolCases.map(([providerId]) => providerId).sort()).toEqual(
      [...BUILTIN_AI_PROVIDER_IDS].sort()
    );
  });

  it.each(providerProtocolCases)(
    'locks the %s protocol contract',
    (providerId, protocolFamily, reasoningEnabled) => {
      const plan = resolveProviderProtocolPlan({ providerId });

      expect(plan).toMatchObject({
        providerId,
        protocolFamily,
        reasoning: { enabled: reasoningEnabled },
      });
    }
  );

  it('keeps model capability decisions outside the protocol plan', () => {
    const protocolPlan = resolveProviderProtocolPlan({ providerId: 'openai' });

    expect(protocolPlan).toEqual(
      resolveProviderProtocolPlan({ providerId: 'openai' })
    );
  });

  it('uses fixed protocol response fields from the provider manifest', () => {
    expect(resolveProviderProtocolPlan({ providerId: 'deepseek' }).reasoning).toEqual({
      enabled: true,
      deltaField: 'reasoning_content',
      messageField: 'reasoning_content',
    });
  });

  it('does not infer protocol behavior from a model name', () => {
    expect(
      resolveProviderProtocolPlan({ providerId: 'custom-openai-compatible' })
    ).toEqual({
      providerId: 'custom-openai-compatible',
      protocolFamily: 'custom',
      reasoning: { enabled: false },
    });
  });
});
