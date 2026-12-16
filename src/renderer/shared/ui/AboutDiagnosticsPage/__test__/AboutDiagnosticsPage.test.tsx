// Unit tests for AboutDiagnosticsPage rendering.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import { AboutDiagnosticsPage } from '../AboutDiagnosticsPage';

describe('AboutDiagnosticsPage', () => {
  it('renders section headings and version details', () => {
    const html = renderToString(
      <MemoryRouter>
        <AboutDiagnosticsPage
          appVersion="0.6.0"
          buildLabel="macOS (arm64)"
          environmentLabel="Development"
          providers={[]}
          memoryStatus={[]}
          connectivityChecks={[]}
          onRunConnectivityCheck={() => undefined}
        />
      </MemoryRouter>
    );

    expect(/About &amp; Diagnostics|关于与诊断/.test(html)).toBe(true);
    expect(/About|关于/.test(html)).toBe(true);
    expect(/Provider Status|提供方状态/.test(html)).toBe(true);
    expect(/Memory &amp; Storage|记忆与存储/.test(html)).toBe(true);
    expect(/Connectivity|连通性/.test(html)).toBe(true);
    expect(html).toContain('0.6.0');
  });
});
