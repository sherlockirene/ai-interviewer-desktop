import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readSource = (relativePath: string): string =>
  readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');

describe('aiTaskProviderCall debug boundary', () => {
  it('Provider 调用文件不直接持有 Debug 序列化和 IPC 写入实现', () => {
    const source = readSource('aiTaskProviderCall.ts');

    expect(source).not.toContain('interface StreamDebugPayload');
    expect(source).not.toContain('const buildDebugPayload');
    expect(source).not.toContain('ipcRenderer');
  });

  it('Debug 模块集中声明传输诊断载荷和开发环境写入能力', () => {
    const source = readSource('aiTaskProviderCallDebug.ts');

    expect(source).toContain('export const buildDebugPayload');
    expect(source).toContain('export const buildStreamProbeDebugPayload');
    expect(source).toContain('export const writeStreamDebugFile');
    expect(source).toContain('export const writeStreamProbeDebugFile');
  });
});
