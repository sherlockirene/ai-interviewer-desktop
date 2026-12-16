// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { AcceleratorDisplay } from '../AcceleratorDisplay';

function renderAccelerator(parts: string[], platform = 'darwin') {
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => {
    root.render(React.createElement(AcceleratorDisplay, { parts, platform }));
  });
  return container;
}

describe('AcceleratorDisplay', () => {
  it('renders each part in a kbd element', () => {
    const container = renderAccelerator(['⌘', '⇧', 'S']);
    const kbds = container.querySelectorAll('kbd');
    expect(kbds.length).toBe(3);
    expect(kbds[0].textContent).toBe('⌘');
    expect(kbds[1].textContent).toBe('⇧');
    expect(kbds[2].textContent).toBe('S');
  });

  it('renders single key without separator', () => {
    const container = renderAccelerator(['F5']);
    expect(container.querySelectorAll('kbd').length).toBe(1);
    expect(container.querySelector('kbd')!.textContent).toBe('F5');
  });

  it('renders + separator on non-mac platforms', () => {
    const container = renderAccelerator(['Ctrl', 'Shift', 'S'], 'win32');
    expect(container.textContent).toContain('+');
  });

  it('renders no + separator on macOS', () => {
    const container = renderAccelerator(['⌘', '⇧', 'S'], 'darwin');
    expect(container.textContent).not.toContain('+');
  });
});
