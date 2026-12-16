import { describe, expect, it } from 'vitest';

import { hasMeaningfulAnswer } from '../replayOverlayUtils';

describe('replayOverlayUtils', () => {
  it('treats reasoning-only partial answer as meaningful', () => {
    expect(
      hasMeaningfulAnswer({
        summary: '',
        keyPoints: [],
        explanation: '',
        reasoning: 'interim reasoning',
      })
    ).toBe(true);
  });
});
