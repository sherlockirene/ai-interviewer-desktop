// @vitest-environment jsdom
// Tests for single-line label behavior in settings labeled fields.

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import { SettingsLabeledField } from '../SettingsLabeledField';

describe('SettingsLabeledField', () => {
  it('renders label as single-line truncating text', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SettingsLabeledField label="这是一个很长很长的参数标题用于验证是否单行显示并被截断">
          <input type="text" />
        </SettingsLabeledField>
      );
    });

    const label = container.querySelector('[data-settings-field-label]');
    expect(label).not.toBeNull();
    expect(label?.className).toContain('whitespace-nowrap');
    expect(label?.className).toContain('truncate');

    root.unmount();
    document.body.removeChild(container);
  });
});
