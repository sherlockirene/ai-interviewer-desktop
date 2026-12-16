// Utility 端执行原识别服务，按序处理 PCM，错误不得携带原始内容。
import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

describe('local STT utility host', () => {
  it('creates the packaged service only in response to start and delivers final events', async () => {
    const module=await import('../sherpaOnnxUtilityHost').catch(()=>null);
    expect(module?.attachSherpaOnnxUtilityHost).toBeTypeOf('function');
    const port=Object.assign(new EventEmitter(),{postMessage:vi.fn()});
    const service={start:vi.fn().mockResolvedValue(undefined),sendAudio:vi.fn().mockResolvedValue([{phase:'partial',text:'文字'}]),finish:vi.fn().mockResolvedValue([{phase:'final',text:'完成'}]),close:vi.fn(),shutdown:vi.fn()};
    const createService=vi.fn(()=>service);
    module!.attachSherpaOnnxUtilityHost(port,createService);
    expect(createService).not.toHaveBeenCalled();
    port.emit('message',{data:{requestId:1,command:'start',resourcesRoot:'/model',input:{sessionId:'a',sampleRate:16000}}});
    port.emit('message',{data:{requestId:2,command:'sendAudio',input:{sessionId:'a',sampleRate:16000,samples:new Float32Array(1)}}});
    port.emit('message',{data:{requestId:3,command:'finish',sessionId:'a'}});
    await vi.waitFor(()=>expect(port.postMessage).toHaveBeenCalledTimes(3));
    expect(createService).toHaveBeenCalledWith({resourcesRoot:'/model'});
    expect(port.postMessage.mock.calls.map(x=>x[0])).toEqual([{requestId:1,ok:true,events:[]},{requestId:2,ok:true,events:[{phase:'partial',text:'文字'}]},{requestId:3,ok:true,events:[{phase:'final',text:'完成'}]}]);
  });

  it('returns a stable failure code instead of raw exception content', async () => {
    const module=await import('../sherpaOnnxUtilityHost').catch(()=>null);
    expect(module?.attachSherpaOnnxUtilityHost).toBeTypeOf('function');
    const port=Object.assign(new EventEmitter(),{postMessage:vi.fn()});
    module!.attachSherpaOnnxUtilityHost(port,()=>{throw new Error('private audio or path');});
    port.emit('message',{data:{requestId:7,command:'start',resourcesRoot:'/model',input:{sessionId:'a',sampleRate:16000}}});
    await vi.waitFor(()=>expect(port.postMessage).toHaveBeenCalled());
    expect(port.postMessage.mock.calls[0][0]).toEqual({requestId:7,ok:false,error:'local_stt_worker_failed'});
  });
});
