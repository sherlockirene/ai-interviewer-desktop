// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { runNumberInputChange } from '../inputParsers';

describe('runNumberInputChange', () => {
  it('skips commit for underflow intermediate number input', () => {
    const onChange = vi.fn();
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '80';

    input.value = '4';
    runNumberInputChange(input.value, onChange, input);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('commits once value reaches valid range', () => {
    const onChange = vi.fn();
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '80';
    input.max = '500';

    input.value = '400';
    runNumberInputChange(input.value, onChange, input);

    expect(onChange).toHaveBeenCalledWith(400);
  });
});
