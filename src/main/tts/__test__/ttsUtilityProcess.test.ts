/** 中文：独立推理进程的成功、退出、取消和超时都必须收口并释放资源。 */
import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('electron', () => ({
  app: { getAppPath: () => '/app', isPackaged: false },
  utilityProcess: { fork: vi.fn() },
}));
const load = () => import('../ttsUtilityProcess').catch(() => null);
const setup = async () => {
  const module = await load();
  const children: Array<
    EventEmitter & {
      postMessage: ReturnType<typeof vi.fn>;
      kill: ReturnType<typeof vi.fn>;
    }
  > = [];
  const fork = () => {
    const child = Object.assign(new EventEmitter(), {
      postMessage: vi.fn(),
      kill: vi.fn(() => true),
    });
    children.push(child);
    return child;
  };
  const service = module?.createLocalTtsUtilityService({
    resourcesRoot: '/assets',
    fork: fork as never,
    timeoutMs: 50,
  });
  return { service, children };
};
afterEach(() => vi.useRealTimers());
describe('Local TTS utility service', () => {
  it('delivers one complete audio and releases its worker; subsequent calls get a clean process', async () => {
    const { service, children } = await setup();
    expect(service).toBeDefined();
    const audio = { bytes: new ArrayBuffer(44), mimeType: 'audio/wav' };
    for (const requestKey of ['one', 'two']) {
      const promise = service!.synthesize({
        requestKey,
        intent: { text: '题干' },
        voiceId: '3',
      });
      const child = children.at(-1)!;
      child.emit('spawn');
      expect(child.postMessage).toHaveBeenCalledWith({
        requestKey,
        intent: { text: '题干' },
        voiceId: '3',
        resourcesRoot: '/assets',
      });
      child.emit('message', { requestKey, ok: true, audio });
      await expect(promise).resolves.toEqual(audio);
      expect(child.kill).toHaveBeenCalledOnce();
    }
  });
  it.each(['cancel', 'exit', 'timeout'] as const)(
    'cleans up and rejects on %s without accepting late audio',
    async reason => {
      const { service, children } = await setup();
      expect(service).toBeDefined();
      vi.useFakeTimers();
      const promise = service!.synthesize({
        requestKey: 'key',
        intent: { text: '题干' },
        voiceId: '3',
      });
      const rejected = expect(promise).rejects.toThrow(/^tts_/);
      const child = children[0];
      child.emit('spawn');
      if (reason === 'cancel') service!.cancel('key');
      else if (reason === 'exit') child.emit('exit', 1);
      else await vi.advanceTimersByTimeAsync(51);
      await rejected;
      expect(child.kill).toHaveBeenCalledOnce();
      child.emit('message', { requestKey: 'key', ok: true, audio: {} });
      expect(service!.cancel('key')).toBe(false);
    }
  );
});

it('Local 竞争统一排队，交互优先于尚未开始的后台任务且同级 FIFO', async () => {
  const {service, children} = await setup();
  const keys = ['running', 'background', 'interactive-1', 'interactive-2'];
  const results = keys.map(requestKey => service!.synthesize({requestKey,
    intent: {text: '题干'}, voiceId: '3',
    priority: requestKey.startsWith('interactive') ? 'interactive' : 'background',
  }).catch(error => error));
  const audio = {bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const};
  try {
    expect(children).toHaveLength(1);
    for (const [index, requestKey] of ['running', 'interactive-1', 'interactive-2', 'background'].entries()) {
      expect(children).toHaveLength(index + 1);
      const child = children[index]; child.emit('spawn');
      expect(child.postMessage).toHaveBeenCalledWith({requestKey, intent: {text: '题干'}, voiceId: '3', resourcesRoot: '/assets'});
      child.emit('message', {requestKey, ok: true, audio});
    }
    expect(await Promise.all(results)).toEqual(keys.map(() => audio));
  } finally {service!.dispose(); await Promise.all(results);}
});

it('排队取消不会启动 worker，也不影响后续任务', async () => {
  const {service, children} = await setup();
  const run = (requestKey: string) => service!.synthesize({requestKey, intent: {text: '题干'}, voiceId: '3'}).catch(error => error);
  const running = run('running'); const cancelled = run('cancelled'); const next = run('next');
  try {
    expect(service!.cancel('cancelled')).toBe(true);
    expect(await cancelled).toMatchObject({message: 'tts_cancelled'});
    expect(children).toHaveLength(1);
    const audio = {bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const};
    children[0].emit('message', {requestKey: 'running', ok: true, audio}); await running;
    expect(children).toHaveLength(2);
    children[1].emit('spawn');
    expect(children[1].postMessage).toHaveBeenCalledWith(expect.objectContaining({requestKey: 'next'}));
    children[1].emit('message', {requestKey: 'next', ok: true, audio});
    expect(await next).toEqual(audio);
  } finally {service!.dispose(); await Promise.all([running, cancelled, next]);}
});

it('关闭服务会取消活动和排队请求，释放时不再启动后续 worker', async () => {
  const {service, children} = await setup();
  const pending = ['a', 'b', 'c'].map(requestKey => service!.synthesize({requestKey, intent: {text: '题干'}, voiceId: '3'}).catch(error => error));
  service!.dispose();
  expect((await Promise.all(pending)).map(error => error.message)).toEqual(['tts_cancelled', 'tts_cancelled', 'tts_cancelled']);
  expect(children).toHaveLength(1);
  expect(children[0].kill).toHaveBeenCalledOnce();
});

it('队列有界，排队耗时计入超时且不会无限等待', async () => {
  vi.useFakeTimers();
  const {service, children} = await setup();
  const results = Array.from({length: 10}, (_, index) => service!.synthesize({requestKey: `q-${index}`, intent: {text: '题干'}, voiceId: '3'}).catch(error => error));
  try {
    expect(await results[9]).toMatchObject({message: 'tts_local_queue_full'});
    expect(children).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(51);
    const outcomes = await Promise.all(results.slice(0, 9));
    expect(outcomes.every(error => error.message === 'tts_local_timeout')).toBe(true);
    expect(service!.cancel('q-8')).toBe(false);
  } finally {service!.dispose(); await Promise.all(results);}
});

it('窗口清理仅取消排队任务，已经运行的推理可完成', async () => {
  const {service, children} = await setup();
  const run = (requestKey: string) => service!.synthesize({requestKey, intent: {text: '题干'}, voiceId: '3'}).catch(error => error);
  const active = run('active'); const queued = run('queued');
  try {
    expect(service!.cancel('active', {queuedOnly: true})).toBe(false);
    expect(service!.cancel('queued', {queuedOnly: true})).toBe(true);
    expect(await queued).toMatchObject({message: 'tts_cancelled'});
    const audio = {bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const};
    children[0].emit('message', {requestKey: 'active', ok: true, audio});
    expect(await active).toEqual(audio); expect(children).toHaveLength(1);
  } finally {service!.dispose(); await Promise.all([active, queued]);}
});
