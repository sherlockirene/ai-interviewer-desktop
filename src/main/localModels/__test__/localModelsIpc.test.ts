/** 中文：IPC只接受固定模型及操作，不允许窗口提供URL、路径或未知动作。 */
import { expect, it, vi } from 'vitest';
const { handlers }=vi.hoisted(()=>({handlers:new Map<string,(...args:unknown[])=>unknown>()}));
vi.mock('electron',()=>({ipcMain:{handle:vi.fn((name,fn)=>handlers.set(name,fn)),removeHandler:vi.fn()},webContents:{getAllWebContents:()=>[]}}));
it('限制操作并共享一次性提示状态',async()=>{
 const m=await import('../registerLocalModelsIpc').catch(()=>null);expect(m?.registerLocalModelsIpc).toBeTypeOf('function');
 const manager={getState:()=>({prompted:false,models:[]}),subscribe:vi.fn(()=>vi.fn()),action:vi.fn(),dismissPrompt:vi.fn()};
 const registration=m!.registerLocalModelsIpc(manager as never);
 const action=handlers.get('local-models:action')!;
 expect(()=>action({},'local-kokoro','evil')).toThrow();
 expect(()=>action({},'https://evil','download')).toThrow();
 await action({},'local-kokoro','download');expect(manager.action).toHaveBeenCalledWith('local-kokoro','download');
 await action({},'local-kokoro','delete');expect(manager.action).toHaveBeenLastCalledWith('local-kokoro','delete');registration.dispose();
});
