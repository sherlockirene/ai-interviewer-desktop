/** 中文：所有视图共享唯一模型快照，不写入能力选择或计费状态。 */
import {expect,it,vi} from 'vitest';
it('先订阅再读快照，事件新状态不会被迟到的旧查询覆盖',async()=>{
 const m=await import('../localModelsClient').catch(()=>null);expect(m?.createLocalModelsClient).toBeTypeOf('function');
 let receive:(state:{prompted:boolean;models:[]})=>void=()=>undefined;
 let resolve:(state:{prompted:boolean;models:[]})=>void=()=>undefined;
 const port={getState:vi.fn(()=>new Promise<{prompted:boolean;models:[]}>(r=>{resolve=r;})),subscribe:vi.fn(fn=>{receive=fn;return vi.fn();}),action:vi.fn(),dismissPrompt:vi.fn()};
 const client=m!.createLocalModelsClient(port);const stop=client.start();receive({prompted:true,models:[]});resolve({prompted:false,models:[]});await Promise.resolve();expect(client.getState().prompted).toBe(true);stop();
});
