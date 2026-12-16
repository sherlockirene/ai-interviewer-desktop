/** 中文：macOS IPC 保留真实失败诊断，取消不触发权限误报。 */
import {afterEach,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({handlers:new Map<string,Function>(),commandError:null as unknown,readError:null as unknown,status:vi.fn(()=> 'granted')}));
vi.mock('node:child_process',()=>({execFile:(_file:string,_args:string[],callback:(error:unknown)=>void)=>callback(state.commandError)}));
vi.mock('node:fs/promises',()=>({mkdtemp:async()=>'/tmp/fixture-shot',readFile:async()=>{if(state.readError)throw state.readError;return new Uint8Array([1]);},rm:async()=>{}}));
vi.mock('electron',()=>({app:{getName:()=> 'Electron',isPackaged:false},systemPreferences:{getMediaAccessStatus:state.status},ipcMain:{handle:(name:string,callback:Function)=>state.handlers.set(name,callback)},BrowserWindow:{},nativeImage:{createFromBuffer:()=>({getSize:()=>({width:20,height:10})})}}));
import {registerRegionCaptureIpc} from '../registerRegionCaptureIpc';
const platform=Object.getOwnPropertyDescriptor(process,'platform')!;
afterEach(()=>{Object.defineProperty(process,'platform',platform);state.commandError=null;state.readError=null;state.handlers.clear();vi.clearAllMocks();});
it('reports granted command failures with safe diagnostics instead of inventing a permission denial',async()=>{
 Object.defineProperty(process,'platform',{value:'darwin'});
 const logger={warn:vi.fn(),info:vi.fn()};
 state.commandError={code:1,stderr:'could not create image from display secret-path'};
 registerRegionCaptureIpc(logger as never);
 await expect(state.handlers.get('ocr:capture-region')!()).rejects.toThrow('capture_failed');
 expect(logger.warn).toHaveBeenCalledWith('[ocr] macOS interactive capture failed',expect.objectContaining({screenPermission:'granted',commandExitCode:1,commandReason:'image_unavailable',failureStage:'command',appName:'Electron',isPackaged:false}));
 expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secret-path');
});
it('does not query or report denied permissions for a cancelled capture',async()=>{
 Object.defineProperty(process,'platform',{value:'darwin'});
 const logger={warn:vi.fn(),info:vi.fn()};state.readError={code:'ENOENT',syscall:'open',path:'/tmp/fixture-shot/capture.png'};
 registerRegionCaptureIpc(logger as never);
 await expect(state.handlers.get('ocr:capture-region')!()).rejects.toThrow('capture_cancelled');
 expect(state.status).not.toHaveBeenCalled();expect(logger.warn).not.toHaveBeenCalled();
});
