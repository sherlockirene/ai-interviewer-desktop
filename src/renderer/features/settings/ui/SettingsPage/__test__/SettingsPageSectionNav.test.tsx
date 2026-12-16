// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, getByRole } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { SettingsPageSectionNav } from '../SettingsPageSectionNav';

describe('SettingsPageSectionNav', () => {
  it('renders items and emits active section change', () => {
    const onChange = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SettingsPageSectionNav
          heading="Sections"
          activeSectionId="general"
          items={[
            { id: 'general', label: 'General' },
            { id: 'provider', label: 'Provider Settings' },
            { id: 'behavior', label: 'Behavior Settings' },
          ]}
          onChange={onChange}
        />
      );
    });

    const behaviorButton = container.querySelector(
      'button[data-testid="settings-section-nav-behavior"]'
    );
    if (!(behaviorButton instanceof HTMLButtonElement)) {
      throw new Error('Behavior nav button not found');
    }

    fireEvent.click(behaviorButton);
    expect(onChange).toHaveBeenCalledWith('behavior');
    expect(behaviorButton.getAttribute('aria-selected')).toBe('false');

    expect(container.querySelector('[data-testid="settings-section-nav-all"]')).toBeNull();
    expect(container.querySelector('[data-testid="settings-section-nav-general"]')?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('[role="tablist"]')?.getAttribute('aria-orientation')).toBe('vertical');
    const search = getByRole(container, 'searchbox');
    act(() => fireEvent.change(search, { target: { value: 'Provider' } }));
    expect(container.querySelector('[data-testid="settings-section-nav-general"]')).toBeNull();
    expect(container.querySelector('[data-testid="settings-section-nav-provider"]')).not.toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
