import { describe, expect, it } from 'vitest';

import {
  resolveAiRequestSystemPrompt,
} from '../aiRequestEnvelopeSystemPrompt';

describe('aiRequestEnvelopeSystemPrompt', () => {
  it('uses the explicit default when the task does not provide a system prompt', () => {
    expect(
      resolveAiRequestSystemPrompt({
        requestSystemPrompt: undefined,
        defaultSystemPrompt: 'service default',
      })
    ).toBe('service default');
  });

  it('prefers explicit request system prompt over default', () => {
    expect(
      resolveAiRequestSystemPrompt({
        requestSystemPrompt: 'task system prompt',
        defaultSystemPrompt: 'service default',
      })
    ).toBe('task system prompt');
  });
});
