/** 中文：模型上传按内容摘要不可变发布，不覆盖应用feed或已有冲突对象。 */
import {expect,it,vi} from 'vitest';
it('相同摘要对象跳过，冲突对象拒绝覆盖',async()=>{
 const m=await import('../modelUpload').catch(()=>null);expect(m?.uploadModelObjects).toBeTypeOf('function');
 const file={key:'local-models/v1/files/'+'a'.repeat(64),path:'/fixture/model',sha256:'a'.repeat(64)};
 const put=vi.fn();await m!.uploadModelObjects([file],{head:async()=>({sha256:file.sha256}),put});expect(put).not.toHaveBeenCalled();
 await expect(m!.uploadModelObjects([file],{head:async()=>({sha256:'bad'}),put})).rejects.toThrow('local_model_remote_conflict');expect(put).not.toHaveBeenCalled();
 await m!.uploadModelObjects([file],{head:async()=>null,put});expect(put).toHaveBeenCalledWith(file);
});
