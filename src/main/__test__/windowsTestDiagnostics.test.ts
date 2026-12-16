// 诊断只导出白名单，取消/保存失败不得泄露路径或原始异常。
import { describe, expect, it, vi } from 'vitest';

describe('Windows test diagnostics', () => {
  it('exports public metadata and explicit untested device states', async () => {
    const module = await import('../windowsTestDiagnostics');
    const report = module.buildWindowsTestDiagnostics({
      metadata: { channel: 'windows-test', apiBaseUrl: 'https://test.example.com/private', commit: 'a'.repeat(40), buildNumber: '1' },
      versions: { app: '0.2.8', electron: '39.6.0', node: '22.0.0' },
      systemVersion: '10.0', arch: 'x64', qdrantStatus: 'running',
      manifest: { target: 'win-x64', runtimeVersion: '1.13.8', modelVersion: '2025-06-30', secret: 'never-export' },
      secret: 'do-not-export', transcript: 'private-audio',
    });
    const json = JSON.stringify(report);
    expect(json).not.toContain('do-not-export');
    expect(json).not.toContain('private');
    expect(report.backendOrigin).toBe('https://test.example.com');
    expect(report.checks.systemAudio).toBe('not_tested');
    expect(report.checks.sqlite).toBe('not_tested');
    expect(report.checks.qdrant).toBe('running');
    expect(report.resources).toEqual({ target: 'win-x64', runtimeVersion: '1.13.8', modelVersion: '2025-06-30' });
  });

  it('does not write on cancel and reports a stable save error', async () => {
    const module = await import('../windowsTestDiagnostics');
    const write = vi.fn(); const showError = vi.fn();
    const report = { schemaVersion: 1 };
    expect(await module.exportWindowsTestDiagnostics({ report,
      choosePath: async () => undefined, write, showError })).toBe('cancelled');
    expect(write).not.toHaveBeenCalled();
    expect(await module.exportWindowsTestDiagnostics({ report,
      choosePath: async () => '/private/path', write: async () => { throw new Error('secret'); }, showError })).toBe('failed');
    expect(showError).toHaveBeenCalledWith('diagnostic_save_failed');
  });
});
