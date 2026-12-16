import { describe, expect, it } from 'vitest';
import type { ShortcutContext } from 'shared/shortcut/types';
import { DEFAULT_SHORTCUT_CONTEXT } from 'shared/shortcut/types';
import { evaluateWhen } from '../WhenEvaluator';

describe('WhenEvaluator', () => {
  const ctx: ShortcutContext = {
    ...DEFAULT_SHORTCUT_CONTEXT,
    focusedArea: 'chatInput',
    modalOpen: false,
    hasLastAnswer: true,
  };

  it('returns matched: true for undefined expression', () => {
    expect(evaluateWhen(undefined, ctx).matched).toBe(true);
  });
  it('evaluates simple equality', () => {
    expect(evaluateWhen("focusedArea == 'chatInput'", ctx).matched).toBe(true);
  });
  it('evaluates simple inequality', () => {
    expect(evaluateWhen("focusedArea != 'promptEditor'", ctx).matched).toBe(true);
  });
  it('evaluates boolean field', () => {
    expect(evaluateWhen('modalOpen == false', ctx).matched).toBe(true);
    expect(evaluateWhen('modalOpen == true', ctx).matched).toBe(false);
  });
  it('evaluates negation', () => {
    expect(evaluateWhen('!modalOpen', ctx).matched).toBe(true);
  });
  it('evaluates AND expression', () => {
    expect(evaluateWhen("focusedArea == 'chatInput' && !modalOpen", ctx).matched).toBe(true);
  });
  it('matches pending question submit when content exists outside the text input', () => {
    const result = evaluateWhen(
      'canSubmitPendingQuestion == true && !modalOpen',
      {
        ...ctx,
        focusedArea: 'none',
        canSubmitPendingQuestion: true,
      }
    );
    expect(result).toEqual({ matched: true });
  });
  it('evaluates OR expression', () => {
    expect(evaluateWhen("focusedArea == 'settings' || hasLastAnswer == true", ctx).matched).toBe(true);
  });
  it('evaluates parenthesized expression', () => {
    expect(evaluateWhen("(focusedArea == 'chatInput' || focusedArea == 'promptEditor') && !modalOpen", ctx).matched).toBe(true);
  });
  it('returns false for mismatched value', () => {
    expect(evaluateWhen("focusedArea == 'settings'", ctx).matched).toBe(false);
  });
  it('returns error for unknown field', () => {
    const result = evaluateWhen("unknownField == 'x'", ctx);
    expect(result.matched).toBe(false);
    expect(result.error).toBeDefined();
  });
  it('returns error for syntax error', () => {
    const result = evaluateWhen("focusedArea == 'chatInput' &&", ctx);
    expect(result.matched).toBe(false);
    expect(result.error).toBeDefined();
  });
});
