/** 中文：跨 Provider 的同一有界队列、取消、超时与空闲释放契约。 */
import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
class Worker extends EventEmitter {
  postMessage = vi.fn();
  kill = vi.fn(()=>true);
}
const input = {image:new Uint8Array([1]),format:'image/png' as const,width:1,height:1,source:'region' as const};
afterEach(()=>vi.useRealTimers());
it('reuses a warm worker, bounds its queue and unloads when idle', async()=>{
  vi.useFakeTimers();
  const module=await import('../localOcrUtilityService').catch(()=>null);
  expect(module?.createLocalOcrUtilityService).toBeTypeOf('function');
  const worker=new Worker(); const fork=vi.fn(()=>worker);
  const service=module!.createLocalOcrUtilityService({fork,modelRoot:()=>'/trusted',idleMs:20,maxQueue:1});
  const first=service.recognize('local-ppocr',input,{requestId:'1'});
  worker.emit('spawn');
  const second=service.recognize('local-ppocr',input,{requestId:'2'});
  await expect(service.recognize('local-ppocr',input,{requestId:'3'})).rejects.toThrow('ocr_local_queue_full');
  worker.emit('message',{requestId:'1',ok:true,result:{text:'first'}});
  await expect(first).resolves.toEqual({text:'first'});
  worker.emit('message',{requestId:'1',ok:true,result:{text:'late'}});
  worker.emit('message',{requestId:'2',ok:true,result:{text:'second'}});
  await expect(second).resolves.toEqual({text:'second'});
  expect(fork).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(21);
  expect(worker.kill).toHaveBeenCalledTimes(1);
  service.dispose();
});
it('cancels only its queued job, kills active inference and replaces worker on provider change',async()=>{
  const {createLocalOcrUtilityService}=await import('../localOcrUtilityService');
  const workers:Worker[]=[];
  const service=createLocalOcrUtilityService({fork:()=>{const w=new Worker();workers.push(w);return w;},modelRoot:()=>'/trusted'});
  const active=new AbortController(); const queued=new AbortController();
  const first=service.recognize('local-ppocr',input,{requestId:'1',signal:active.signal});
  const firstError=expect(first).rejects.toThrow('ocr_cancelled');
  workers[0].emit('spawn');
  const second=service.recognize('local-tesseract',input,{requestId:'2',signal:queued.signal});
  const secondError=expect(second).rejects.toThrow('ocr_cancelled');
  queued.abort(); await secondError;
  expect(workers[0].kill).not.toHaveBeenCalled();
  active.abort(); await firstError;
  expect(workers[0].kill).toHaveBeenCalledTimes(1);
  const third=service.recognize('local-tesseract',input,{requestId:'3'});
  workers[1].emit('spawn');workers[1].emit('message',{requestId:'3',ok:true,result:{text:'ok'}});
  await expect(third).resolves.toEqual({text:'ok'});
  service.dispose();
});
it('includes queue time in timeout and rejects pending work on shutdown',async()=>{
 vi.useFakeTimers();
 const {createLocalOcrUtilityService}=await import('../localOcrUtilityService');
 const worker=new Worker(); const service=createLocalOcrUtilityService({fork:()=>worker,modelRoot:()=>'/trusted',timeoutMs:10});
 const first=service.recognize('local-ppocr',input,{requestId:'1'});
 const firstError=expect(first).rejects.toThrow('ocr_local_timeout');
 const second=service.recognize('local-ppocr',input,{requestId:'2'});
 const secondError=expect(second).rejects.toThrow('ocr_local_timeout');
 await vi.advanceTimersByTimeAsync(11);await firstError;await secondError;
 const third=service.recognize('local-ppocr',input,{requestId:'3'});
 const thirdError=expect(third).rejects.toThrow('ocr_local_disposed');
 service.dispose();await thirdError;
});
