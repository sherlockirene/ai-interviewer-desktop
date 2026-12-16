// PendingQuestionEditor Storybook regression tests for serializable story args.
import { describe, expect, it } from 'vitest';

import meta from '../__storybooks__/PendingQuestionEditor.stories';

describe('PendingQuestionEditor stories', () => {
  it('does not expose a mutable textarea ref through Storybook args', () => {
    expect('textareaRef' in (meta.args ?? {})).toBe(false);
  });
});
