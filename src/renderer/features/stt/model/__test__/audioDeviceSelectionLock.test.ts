// 设备选择使用调用时状态，旧回调也不能在识别期间修改来源。
import { describe, expect, it, vi } from 'vitest';

describe('stopped-only audio source selection',()=>{
  it('locks starting, listening and stopping, and unlocks after stopping',async()=>{
    const module=await import('../audioDeviceSelectionLock').catch(()=>null);
    expect(module?.createStoppedAudioDeviceSetter).toBeTypeOf('function');
    let state: {status:'idle'|'listening';operation?:'idle'|'starting'|'stopping'}={status:'idle'};
    const change=vi.fn();
    const select=module!.createStoppedAudioDeviceSetter(()=>state,change);
    select('mic-1'); expect(change).toHaveBeenLastCalledWith('mic-1');
    for(const next of [{status:'idle',operation:'starting'},{status:'listening',operation:'idle'},{status:'idle',operation:'stopping'}] as const){state=next;select('mic-2');expect(change).toHaveBeenCalledTimes(1);}
    state={status:'idle',operation:'idle'};select('mic-2');expect(change).toHaveBeenLastCalledWith('mic-2');
  });
});
