// Unit tests for AboutScreen — verifies dynamic version, branding, and diagnostics wiring.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { version, displayName } from '~/package.json';

import { AboutScreen } from '../ui/AboutScreen';

describe('AboutScreen', () => {
  it('renders the dynamic version from package.json (not hardcoded)', () => {
    const html = renderToString(
      <MemoryRouter>
        <AboutScreen />
      </MemoryRouter>,
    );

    // Must contain the version from package.json
    expect(html).toContain(version);
  });

  it('renders the product name from package.json displayName', () => {
    const html = renderToString(
      <MemoryRouter>
        <AboutScreen />
      </MemoryRouter>,
    );

    // The product name (displayName) should appear in the branded header
    expect(html).toContain(displayName);
  });

  it('renders diagnostics sections (provider, memory, connectivity)', () => {
    const html = renderToString(
      <MemoryRouter>
        <AboutScreen />
      </MemoryRouter>,
    );

    // These are the section headings from AboutDiagnosticsPage (English + Chinese)
    expect(/About &amp; Diagnostics|关于与诊断/.test(html)).toBe(true);
    expect(/Provider Status|提供方状态/.test(html)).toBe(true);
  });

  it('renders the version in the about section card', () => {
    const html = renderToString(
      <MemoryRouter>
        <AboutScreen />
      </MemoryRouter>,
    );

    // The version label row should contain the actual version
    expect(html).toContain(`>${version}<`);
  });
});
