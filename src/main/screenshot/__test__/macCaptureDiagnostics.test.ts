/** 中文：截图失败日志可诊断，同时不泄漏命令原始输出或截图路径。 */
import {expect,it} from 'vitest';
it('keeps granted capture failures distinct from permissions and records bounded command diagnostics',async()=>{
 const module=await import('../macCaptureDiagnostics').catch(()=>null);
 expect(module?.describeMacCaptureFailure).toBeTypeOf('function');
 const detail=module!.describeMacCaptureFailure({code:1,stderr:'could not create image from display /private/secret.png',message:'private context'},'command');
 expect(detail).toMatchObject({failureStage:'command',commandExitCode:1,commandReason:'image_unavailable'});
 expect(JSON.stringify(detail)).not.toContain('secret');expect(JSON.stringify(detail)).not.toContain('private context');
 expect(module!.describeMacCaptureFailure({code:'ENOENT',path:'/private/data'},'read')).toMatchObject({failureStage:'read',systemErrorCode:'ENOENT'});
});
