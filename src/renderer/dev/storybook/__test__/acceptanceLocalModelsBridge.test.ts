/** 中文：验收资源只读固定随包声明和当前故事内存，不触碰用户模型或网络。 */
import {expect,it,vi} from 'vitest';
it('owns independent resource snapshots and cleans up subscriptions',async()=>{
 const module=await import('../acceptanceLocalModelsBridge').catch(()=>null);
 expect(module?.createAcceptanceLocalModelsBridge).toBeTypeOf('function');
 const first=module!.createAcceptanceLocalModelsBridge();const second=module!.createAcceptanceLocalModelsBridge();
 const before=await first.getState();expect(before.models.every(m=>m.phase==='ready'&&m.runtimeReady)).toBe(true);
 const listener=vi.fn();const unsubscribe=first.subscribe(listener);
 await first.dismissPrompt();expect(listener).toHaveBeenCalledTimes(1);unsubscribe();
 await expect(first.action('unknown','download')).rejects.toThrow('local_model_unknown');
 expect(await second.getState()).toEqual(before);
});
