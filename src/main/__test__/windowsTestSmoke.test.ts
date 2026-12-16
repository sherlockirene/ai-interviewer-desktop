// 固定测试音频解析与原生冒烟顺序，失败也必须清理子进程和临时目录。
import { describe, expect, it, vi } from 'vitest';

describe('packaged native smoke', () => {
  it('cleans up all resources when STT fails', async () => {
    const module = await import('../windowsTestSmoke');
    const stop = vi.fn(); const clean = vi.fn(); const write = vi.fn();
    const result = await module.executeWindowsTestSmoke({
      sqlite: async () => {}, startQdrant: async () => 'running', stopQdrant: stop,
      stt: async () => { throw new Error('secret-path'); }, cleanup: clean, write,
    });
    expect(result.ok).toBe(false);
    expect(result.checks.localStt).toBe('failed');
    expect(stop).toHaveBeenCalledTimes(1);
    expect(clean).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(write.mock.calls)).not.toContain('secret-path');
  });

  it('reports success only when every real check passes', async () => {
    const module = await import('../windowsTestSmoke');
    const result = await module.executeWindowsTestSmoke({ sqlite: async () => {},
      startQdrant: async () => 'running', stopQdrant: async () => {}, stt: async () => {}, cleanup: async () => {}, write: async () => {},
    });
    expect(result).toEqual({ ok: true, checks: { sqlite: 'passed', qdrant: 'passed', localStt: 'passed', cleanup: 'passed' } });
  });
});

it('包内TTS运行库加载失败也阻止发布',async()=>{
 const module=await import('../windowsTestSmoke');
 const result=await module.executeWindowsTestSmoke({sqlite:async()=>{},startQdrant:async()=>'running',stopQdrant:async()=>{},stt:async()=>{},tts:async()=>{throw new Error('native-missing');},cleanup:async()=>{},write:async()=>{}});
 expect(result.ok).toBe(false);expect(result.checks.localTts).toBe('failed');
});
