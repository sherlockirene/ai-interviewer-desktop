// Windows 使用构建期 Python 3.11 解压，避免外部 tar/bzip2 的管道停滞。
import { describe, expect, it } from 'vitest';

describe('local STT archive extraction', () => {
  it('uses Python bz2 extraction instead of Windows tar/bzip2 processes', async () => {
    const module = await import('../sync-local-stt-assets.mjs');
    const command = module.getLocalSttExtractionCommand({ platform: 'win32',
      archivePath: 'D:\\work space\\model.tar.bz2', temporaryDirectory: 'D:\\work space', systemRoot: 'C:\\Windows' });
    expect(command.executable).toBe('python');
    expect(command.args[0]).toBe('-c');
    expect(command.args[1]).toContain("mode='r:bz2'");
    expect(command.args[1]).toContain("filter='data'");
    expect(command.args[2]).toBe('model.tar.bz2');
    expect(command.cwd).toBe('D:\\work space');
    expect(command.timeout).toBe(120_000);
  });
  it('preserves existing Mac extraction arguments', async () => {
    const module = await import('../sync-local-stt-assets.mjs');
    expect(module.getLocalSttExtractionCommand({ platform: 'darwin', archivePath: '/tmp/model.tar.bz2', temporaryDirectory: '/tmp' }))
      .toEqual({ executable: 'tar', args: ['xjf', '/tmp/model.tar.bz2', '-C', '/tmp'] });
  });
});
