// 后台模型启动不可阻塞主线程；取消、崩溃和会话终态必须隔离。
import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ utilityProcess: { fork: vi.fn() } }));

class Child extends EventEmitter {
  messages: Array<Record<string, unknown>> = [];
  kill = vi.fn(() => { queueMicrotask(() => this.emit('exit', 0)); return true; });
  postMessage(message: Record<string, unknown>) { this.messages.push(message); }
  reply(index: number, events: unknown[] = []) {
    this.emit('message', { requestId: this.messages[index].requestId, ok: true, events });
  }
}
const setup = async () => {
  const module = await import('../createBackgroundSherpaOnnxSttService').catch(() => null);
  expect(module?.createBackgroundSherpaOnnxSttService).toBeTypeOf('function');
  const children: Child[] = [];
  const service = module!.createBackgroundSherpaOnnxSttService({resourcesRoot:'/resources/local-stt',fork:()=>{
    const child = new Child(); children.push(child); queueMicrotask(()=>child.emit('spawn')); return child;
  }, timeoutMs:100});
  return {service,children};
};

describe('background local STT', () => {
  afterEach(()=>vi.useRealTimers());
  it('handles utility fatal errors without crashing the application',async()=>{
    const {service,children}=await setup();
    const start=service.start({sessionId:'a',sampleRate:16000});
    const rejected=expect(start).rejects.toMatchObject({reason:'local_stt_worker_failed'});
    expect(()=>children[0].emit('error','FatalError','native','private report')).not.toThrow();
    await rejected; await service.shutdown();
  });
  it('starts lazily and keeps the parent timer responsive while the worker is loading', async () => {
    const {service,children}=await setup();
    expect(children).toHaveLength(0);
    let ready=false;
    const start=service.start({sessionId:'a',sampleRate:16000}).then(()=>{ready=true;});
    await new Promise(resolve=>setTimeout(resolve,5));
    expect(ready).toBe(false);
    expect(children[0].messages[0]).toMatchObject({command:'start',resourcesRoot:'/resources/local-stt'});
    children[0].reply(0); await start;
    const audio=service.sendAudio({sessionId:'a',sampleRate:16000,samples:new Float32Array([0.1])});
    children[0].reply(1,[{phase:'partial',text:'测试'}]);
    await expect(audio).resolves.toEqual([{phase:'partial',text:'测试'}]);
    const finish=service.finish('a'); children[0].reply(2,[{phase:'final',text:'测试完成'}]);
    await expect(finish).resolves.toEqual([{phase:'final',text:'测试完成'}]);
    expect(children[0].kill).toHaveBeenCalledOnce();
    await expect(service.sendAudio({sessionId:'a',sampleRate:16000,samples:new Float32Array(1)})).rejects.toMatchObject({reason:'stt_not_running'});
  });

  it('cancels a loading model without waiting for it and permits restarting the same ID', async () => {
    const {service,children}=await setup();
    const first=service.start({sessionId:'a',sampleRate:16000});
    const rejected=expect(first).rejects.toMatchObject({reason:'stt_cancelled'});
    await service.close('a'); await rejected;
    const second=service.start({sessionId:'a',sampleRate:16000}); await Promise.resolve();
    children[0].emit('message',{requestId:1,ok:true});
    children[1].reply(0); await second;
    await service.shutdown();
    expect(children[1].kill).toHaveBeenCalled();
  });

  it('isolates worker crashes and preserves another running session', async () => {
    const {service,children}=await setup();
    const a=service.start({sessionId:'a',sampleRate:16000});
    const b=service.start({sessionId:'b',sampleRate:16000}); await Promise.resolve();
    children[0].reply(0); children[1].reply(0); await Promise.all([a,b]);
    const pending=service.sendAudio({sessionId:'a',sampleRate:16000,samples:new Float32Array(1)});
    children[0].emit('exit',1);
    await expect(pending).rejects.toMatchObject({reason:'local_stt_worker_exited'});
    const other=service.sendAudio({sessionId:'b',sampleRate:16000,samples:new Float32Array(1)});
    children[1].reply(1); await expect(other).resolves.toEqual([]);
    await service.shutdown();
  });

  it('times out a non-responsive worker and releases it', async () => {
    const {service,children}=await setup();
    const start=service.start({sessionId:'a',sampleRate:16000});
    await expect(start).rejects.toMatchObject({reason:'local_stt_worker_timeout'});
    expect(children[0].kill).toHaveBeenCalled();
    await service.shutdown();
  });
});
