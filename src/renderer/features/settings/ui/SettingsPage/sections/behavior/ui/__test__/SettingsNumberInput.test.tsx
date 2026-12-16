// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SettingsNumberInput } from '../SettingsNumberInput';

describe('SettingsNumberInput', () => {
  it('keeps intermediate underflow draft instead of snapping to min', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const Harness = () => {
      const [value, setValue] = useState(300);
      return (
        <SettingsNumberInput
          ariaLabel="Merge gap (ms)"
          className="input"
          min={80}
          max={500}
          step={10}
          value={value}
          onValueChange={next => {
            setValue(next);
          }}
        />
      );
    };

    act(() => {
      root.render(<Harness />);
    });

    const input = container.querySelector(
      'input[aria-label="Merge gap (ms)"]'
    ) as HTMLInputElement | null;
    if (!(input instanceof HTMLInputElement)) {
      throw new Error('Merge gap input not found');
    }

    fireEvent.change(input, { target: { value: '4' } });
    expect(input.value).toBe('4');

    fireEvent.change(input, { target: { value: '40' } });
    expect(input.value).toBe('40');

    fireEvent.change(input, { target: { value: '400' } });
    expect(input.value).toBe('400');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
