// @vitest-environment jsdom
// Layout tests for stream settings section toggle row alignment.

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import { StreamSettingsSection } from '../StreamSettingsSection';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';

const queryToggleRow = (container: HTMLDivElement): HTMLLabelElement | null => {
  const labels = container.querySelectorAll('label');
  const expectedText = SETTINGS_PAGE_TEXT.advanced.streamThrottle.enabledLabel;
  for (const label of labels) {
    if (label.textContent?.includes(expectedText)) {
      return label as HTMLLabelElement;
    }
  }
  return null;
};

describe('StreamSettingsSection layout', () => {
  it('keeps adaptive throttle label row in one-line left-right alignment', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<StreamSettingsSection />);
    });

    const row = queryToggleRow(container);
    expect(row).not.toBeNull();
    expect(row?.className).toContain('flex');
    expect(row?.className).toContain('justify-between');
    expect(row?.className).not.toContain('border');

    root.unmount();
    document.body.removeChild(container);
  });
});
