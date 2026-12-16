// Pending Question macOS STT Storybook 状态契约测试。
import { describe, expect, it } from 'vitest';

import * as stories from '../__storybooks__/PendingQuestionPanel.stories';

describe('PendingQuestionPanel stories', () => {
  it('exposes listening, inline partial, and committed macOS states', () => {
    expect(Object.keys(stories)).toEqual(
      expect.arrayContaining([
        'MacosListening',
        'MacosInlinePartial',
        'MacosCommittedFinal',
      ])
    );
  });

  it('keeps the sentence-window capture story for batch providers', () => {
    expect(stories.SttCaptureActive).toBeDefined();
  });
});
