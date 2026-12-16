/** 中文：本地 IPC 按 Renderer 拥有请求，外部输入不能指定资源路径或取消他人请求。 */
import { describe, expect, it, vi } from 'vitest';
const { handlers } = vi.hoisted(() => ({
  handlers: new Map<string, Function>(),
}));
vi.mock('electron', () => ({
  ipcMain: {
    handle: (key: string, handler: Function) => handlers.set(key, handler),
    removeHandler: vi.fn(),
  },
}));
describe('Local TTS IPC', () => {
  it('scopes request and cancellation to the sender and disposes on shutdown', async () => {
    const module = await import('../registerTtsIpc').catch(() => null);
    const audio = {
      bytes: new ArrayBuffer(44),
      mimeType: 'audio/wav' as const,
    };
    const synthesize = vi.fn(async () => audio);
    const cancel = vi.fn(() => true);
    const dispose = vi.fn();
    const ipc = module?.registerTtsIpc({
      service: { synthesize, cancel, dispose },
      getStatus: () => ({ ready: true }),
    });
    expect(ipc).toBeDefined();
    const sender = { id: 7, once: vi.fn() };
    const input = {
      requestKey: 'key',
      intent: { text: '题干' },
      voiceId: '3',
      resourcesRoot: '/untrusted',
    };
    await expect(
      handlers.get('tts:local:synthesize')!({ sender }, input)
    ).resolves.toEqual({ requestKey: 'key', ok: true, audio });
    expect(synthesize).toHaveBeenCalledWith({
      requestKey: '7:key',
      intent: { text: '题干' },
      voiceId: '3',
    });
    handlers.get('tts:local:cancel')!({ sender: { id: 8 } }, 'key');
    expect(cancel).toHaveBeenCalledWith('8:key');
    ipc!.shutdown();
    expect(dispose).toHaveBeenCalledOnce();
  });
});

it('只透传已知调度优先级到共享 Local 服务', async () => {
  const {registerTtsIpc} = await import('../registerTtsIpc');
  const synthesize = vi.fn(async () => ({bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const}));
  const ipc = registerTtsIpc({service: {synthesize, cancel: vi.fn(), dispose: vi.fn()}, getStatus: () => ({ready: true})});
  try {
    await handlers.get('tts:local:synthesize')!({sender: {id: 7, once: vi.fn()}}, {requestKey: 'background', intent: {text: '题干'}, voiceId: '3', priority: 'background'});
    expect(synthesize).toHaveBeenCalledWith(expect.objectContaining({requestKey: '7:background', priority: 'background'}));
  } finally {ipc.shutdown();}
});

it('窗口清理按发送窗口传递 queuedOnly，不能扩大为强制取消', async () => {
  const {registerTtsIpc} = await import('../registerTtsIpc');
  const cancel = vi.fn(() => true);
  const ipc = registerTtsIpc({service: {synthesize: vi.fn(), cancel, dispose: vi.fn()}, getStatus: () => ({ready: true})});
  try {
    handlers.get('tts:local:cancel')!({sender: {id: 7}}, 'prefetch', {queuedOnly: true});
    expect(cancel).toHaveBeenCalledWith('7:prefetch', {queuedOnly: true});
  } finally {ipc.shutdown();}
});
