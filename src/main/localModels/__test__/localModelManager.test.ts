/** 中文：独立临时目录验证下载、取消和重启，网络全部受控且不访问用户目录。 */
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import type {
  LocalModelAction,
  LocalModelDescriptor,
} from 'shared/localModels/types';
const bytes = Buffer.from('model-data');
const model: LocalModelDescriptor = { runtime: { directory: 'fixture', version: '1', requiredFiles: [], targets: ['win-x64'] }, id: 'local-kokoro', name: 'Kokoro', capability: 'tts', version: 'fixed', sizeBytes: bytes.length, files: [{relativePath:'models/kokoro/model.onnx',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}] };
const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root,{recursive:true,force:true}); });
const setup = async (
 fetcher: typeof fetch = vi.fn(async()=>new Response(bytes)),
 options: {removeDirectory?:(path:string)=>Promise<void>} = {}
) => {
 const root = await mkdtemp(join(tmpdir(),'local-model-test-')); roots.push(root);
 const module = await import('../localModelManager').catch(()=>null);
 expect(module?.createLocalModelManager).toBeTypeOf('function');
 const manager = await module!.createLocalModelManager({runtimeReady:()=>true,root,catalog:[model],fetcher,baseUrl:'https://fixture.invalid/models',...options});
 return {manager,root,fetcher};
};
const wait = async (predicate:()=>boolean) => { await vi.waitFor(()=>expect(predicate()).toBe(true)); };
it('未确认不联网，提示只记录一次，重复部署及应用重启复用模型',async()=>{
 const {manager,root,fetcher}=await setup(); expect(fetcher).not.toHaveBeenCalled();
 await manager.dismissPrompt(); expect(manager.getState().prompted).toBe(true);
 await manager.action(model.id,'download'); await wait(()=>manager.getState().models[0].phase==='ready');
 expect(await readFile(join(manager.modelRoot(model.id),'models/kokoro/model.onnx'))).toEqual(bytes);
 await manager.action(model.id,'download'); expect(fetcher).toHaveBeenCalledTimes(1);
 await manager.shutdown();
 const m=await import('../localModelManager'); const restarted=await m.createLocalModelManager({runtimeReady:()=>true,root,catalog:[model],fetcher});
 expect(restarted.getState()).toMatchObject({prompted:true,models:[{phase:'ready'}]}); expect(fetcher).toHaveBeenCalledTimes(1); await restarted.shutdown();
});
it('失败摘要不部署，错误不包含远程明文',async()=>{
 const {manager}=await setup(vi.fn(async()=>new Response(Buffer.from('wrong-data'))));
 await manager.action(model.id,'download'); await wait(()=>manager.getState().models[0].phase==='failed');
 expect(manager.getState().models[0].error).toBe('local_model_checksum_failed'); await manager.shutdown();
});
it('暂停后按Range续传，取消移除任务及未完成数据',async()=>{
 let first=true;
 const fetcher=vi.fn(async (_url:RequestInfo|URL,init?:RequestInit)=>{
  if(!first){expect(new Headers(init?.headers).get('range')).toBe('bytes=5-'); return new Response(bytes.subarray(5),{status:206,headers:{'content-range':`bytes 5-9/10`}});}
  first=false;
  return new Response(new ReadableStream({start(controller){controller.enqueue(bytes.subarray(0,5));init?.signal?.addEventListener('abort',()=>controller.error(new DOMException('aborted','AbortError')));}}));
 });
 const {manager}=await setup(fetcher);
 await manager.action(model.id,'download'); await wait(()=>manager.getState().models[0].downloadedBytes===5);
 await manager.action(model.id,'pause'); expect(manager.getState().models[0].phase).toBe('paused');
 await manager.action(model.id,'download'); await wait(()=>manager.getState().models[0].phase==='ready'); expect(fetcher).toHaveBeenCalledTimes(2); await manager.shutdown();
});
it('下载时取消后不复活、不自动重试，重新打开仍未部署',async()=>{
 const fetcher=vi.fn(async (_url:RequestInfo|URL,init?:RequestInit)=>new Response(new ReadableStream({start(c){c.enqueue(bytes.subarray(0,3));init?.signal?.addEventListener('abort',()=>c.error(new DOMException('aborted','AbortError')));}})));
 const {manager,root}=await setup(fetcher); await manager.action(model.id,'download'); await wait(()=>manager.getState().models[0].downloadedBytes===3);
 await manager.action(model.id,'cancel'); expect(manager.getState().models[0]).toMatchObject({phase:'missing',downloadedBytes:0}); await manager.shutdown();
 const m=await import('../localModelManager'); const restarted=await m.createLocalModelManager({runtimeReady:()=>true,root,catalog:[model],fetcher});expect(restarted.getState().models[0].phase).toBe('missing');await restarted.shutdown();
});
it('拒绝未知模型与任意URL操作',async()=>{const {manager}=await setup();await expect(manager.action('unknown' as typeof model.id,'download')).rejects.toThrow('local_model_unknown'); await manager.shutdown();});

it('升级或开发环境已有模型直接迁移，不发起网络下载', async () => {
  const {mkdir,writeFile}=await import('node:fs/promises');
  const root=await mkdtemp(join(tmpdir(),'local-model-upgrade-'));roots.push(root);
  const legacy=join(root,'legacy');await mkdir(join(legacy,'models/kokoro'),{recursive:true});await writeFile(join(legacy,'models/kokoro/model.onnx'),bytes);
  const module=await import('../localModelManager');const fetcher=vi.fn();
  const manager=await module.createLocalModelManager({runtimeReady:()=>true,root:join(root,'persistent'),catalog:[model],fetcher,legacyRoots:{'local-kokoro':legacy}});
  expect(manager.getState().models[0].phase).toBe('ready');expect(fetcher).not.toHaveBeenCalled();await manager.shutdown();
});

it('退出时下载转暂停，重启仅恢复断点且不擅自联网', async () => {
 const fetcher=vi.fn(async (_url:RequestInfo|URL,init?:RequestInit)=>new Response(new ReadableStream({start(c){c.enqueue(bytes.subarray(0,5));init?.signal?.addEventListener('abort',()=>c.error(new DOMException('aborted','AbortError')));}})));
 const {manager,root}=await setup(fetcher);await manager.action(model.id,'download');await wait(()=>manager.getState().models[0].downloadedBytes===5);await manager.shutdown();
 const module=await import('../localModelManager');const nextFetch=vi.fn(async (_url:RequestInfo|URL,init?:RequestInit)=>{expect(new Headers(init?.headers).get('Range')).toBe('bytes=5-');return new Response(bytes.subarray(5),{status:206,headers:{'content-range':'bytes 5-9/10'}});});
 const restarted=await module.createLocalModelManager({runtimeReady:()=>true,root,catalog:[model],fetcher:nextFetch});expect(restarted.getState().models[0]).toMatchObject({phase:'paused',downloadedBytes:5});expect(nextFetch).not.toHaveBeenCalled();await restarted.action(model.id,'download');await wait(()=>restarted.getState().models[0].phase==='ready');await restarted.shutdown();
});
it('服务器忽略Range时重写完整文件，不把两份内容拼接', async()=>{
 const {mkdir,writeFile}=await import('node:fs/promises');
 const {manager,root}=await setup(vi.fn(async()=>new Response(bytes)));
 const staging=join(root,model.id,`${model.version}.partial`,'models/kokoro');await mkdir(staging,{recursive:true});await writeFile(join(staging,'model.onnx.part'),bytes.subarray(0,5));
 await manager.action(model.id,'download');await wait(()=>manager.getState().models[0].phase==='ready');expect(await readFile(join(manager.modelRoot(model.id),'models/kokoro/model.onnx'))).toEqual(bytes);await manager.shutdown();
});

it('不同能力共享队列，重复点击不创建重复下载', async () => {
 const root=await mkdtemp(join(tmpdir(),'local-model-queue-'));roots.push(root);
 let release:()=>void=()=>undefined;const gate=new Promise<void>(resolve=>{release=resolve;});let count=0;
 const fetcher=vi.fn(async()=>{if(count++===0)await gate;return new Response(bytes);});
 const module=await import('../localModelManager');
 const second:LocalModelDescriptor={...model,id:'local-sherpa-onnx',capability:'stt'};
 const manager=await module.createLocalModelManager({runtimeReady:()=>true,root,catalog:[model,second],fetcher});
 await manager.action(model.id,'download');await manager.action(second.id,'download');await manager.action(model.id,'download');
 await wait(()=>fetcher.mock.calls.length===1);expect(manager.getState().models[1].phase).toBe('queued');
 release();await wait(()=>manager.getState().models.every(item=>item.phase==='ready'));expect(fetcher).toHaveBeenCalledTimes(2);await manager.shutdown();
});

it('校验阶段被打断后恢复为暂停并复用已经下载的文件', async()=>{
 const {mkdir,writeFile}=await import('node:fs/promises');const root=await mkdtemp(join(tmpdir(),'local-model-verify-restart-'));roots.push(root);
 await writeFile(join(root,'state.json'),JSON.stringify({prompted:true,tasks:{'local-kokoro':'verifying'}}));
 const directory=join(root,model.id,`${model.version}.partial`,'models/kokoro');await mkdir(directory,{recursive:true});await writeFile(join(directory,'model.onnx'),bytes);
 const module=await import('../localModelManager');const fetcher=vi.fn();const manager=await module.createLocalModelManager({runtimeReady:()=>true,root,catalog:[model],fetcher});
 expect(manager.getState().models[0]).toMatchObject({phase:'paused',downloadedBytes:10});await manager.action(model.id,'download');await wait(()=>manager.getState().models[0].phase==='ready');expect(fetcher).not.toHaveBeenCalled();await manager.shutdown();
});
it('损坏的状态记录不能阻止整个应用启动',async()=>{
 const {writeFile}=await import('node:fs/promises');const root=await mkdtemp(join(tmpdir(),'local-model-invalid-state-'));roots.push(root);await writeFile(join(root,'state.json'),'null');const module=await import('../localModelManager');const manager=await module.createLocalModelManager({runtimeReady:()=>true,root,catalog:[model],fetcher:vi.fn()});expect(manager.getState()).toMatchObject({prompted:false,models:[{phase:'missing'}]});await manager.shutdown();
});

it('取消尚在清理时重新下载，旧任务不能删除新任务的数据',async()=>{
 let calls=0;let release:()=>void=()=>undefined;const gate=new Promise<void>(resolve=>{release=resolve;});
 const fetcher=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{if(calls++===0)return new Response(new ReadableStream({start(c){c.enqueue(bytes.subarray(0,3));init?.signal?.addEventListener('abort',()=>c.error(new DOMException('aborted','AbortError')));}}));await gate;return new Response(bytes);});
 const {manager}=await setup(fetcher);await manager.action(model.id,'download');await wait(()=>manager.getState().models[0].downloadedBytes===3);
 await Promise.all([manager.action(model.id,'cancel'),manager.action(model.id,'download')]);release();await wait(()=>manager.getState().models[0].phase==='ready');expect(await readFile(join(manager.modelRoot(model.id),'models/kokoro/model.onnx'))).toEqual(bytes);await manager.shutdown();
});

it('reports runtime readiness independently from downloaded model data',async()=>{
 const root=await mkdtemp(join(tmpdir(),'runtime-status-'));
 try{
 const catalog=[{id:'local-ocr',name:'OCR',capability:'ocr' as const,version:'1',sizeBytes:0,files:[],runtime:{directory:'runtime',version:'1',requiredFiles:[],targets:['darwin-arm64']}}];
 const {createLocalModelManager}=await import('../localModelManager');
 const manager=await createLocalModelManager({root,catalog,runtimeReady:()=>false});
 expect(manager.getState().models[0].runtimeReady).toBe(false);
 await expect(manager.action('local-ocr','download')).rejects.toThrow('local_model_runtime_unavailable');
 await manager.shutdown();
 }finally{await rm(root,{recursive:true,force:true});}
});
it('未提供运行库探针时保持不可用，不把未验证当成已就绪',async()=>{
 const root=await mkdtemp(join(tmpdir(),'runtime-unknown-'));roots.push(root);
 const {createLocalModelManager}=await import('../localModelManager');
 const manager=await createLocalModelManager({root,catalog:[model],fetcher:vi.fn()});
 expect(manager.getState().models[0].runtimeReady).toBe(false);
 await expect(manager.action(model.id,'download')).rejects.toThrow('local_model_runtime_unavailable');
 await manager.shutdown();
});

it('删除已部署模型后清理持久权重并发布未部署状态', async () => {
  const { manager, root, fetcher } = await setup();
  await manager.action(model.id, 'download');
  await wait(() => manager.getState().models[0].phase === 'ready');
  const deployedFile = join(manager.modelRoot(model.id), 'models/kokoro/model.onnx');
  expect(await readFile(deployedFile)).toEqual(bytes);

  await manager.action(model.id, 'delete' as LocalModelAction);

  expect(manager.getState().models[0]).toMatchObject({
    phase: 'missing',
    downloadedBytes: 0,
    error: undefined,
    runtimeReady: true,
  });
  await expect(readFile(deployedFile)).rejects.toMatchObject({ code: 'ENOENT' });
  await manager.shutdown();

  const { createLocalModelManager } = await import('../localModelManager');
  const restarted = await createLocalModelManager({
    runtimeReady: () => true,
    root,
    catalog: [model],
    fetcher,
  });
  expect(restarted.getState().models[0].phase).toBe('missing');
  await restarted.action(model.id, 'download');
  await wait(() => restarted.getState().models[0].phase === 'ready');
  expect(fetcher).toHaveBeenCalledTimes(2);
  await restarted.shutdown();
});

it('未部署模型拒绝删除，避免把取消和卸载混为同一动作', async () => {
  const { manager, fetcher } = await setup();

  await expect(
    manager.action(model.id, 'delete' as LocalModelAction)
  ).rejects.toThrow('local_model_not_deployed');

  expect(manager.getState().models[0]).toMatchObject({
    phase: 'missing',
    downloadedBytes: 0,
  });
  expect(fetcher).not.toHaveBeenCalled();
  await manager.shutdown();
});

it('删除期间发布处理中状态，文件系统删除失败时恢复准确状态', async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  let failDelete = false;
  const removeDirectory = vi.fn(async (path: string) => {
    await gate;
    if (failDelete) throw new Error('fixture_delete_failed');
    await rm(path, { recursive: true, force: true });
  });
  const { manager } = await setup(undefined, { removeDirectory });
  await manager.action(model.id, 'download');
  await wait(() => manager.getState().models[0].phase === 'ready');
  failDelete = true;

  const deletion = manager.action(model.id, 'delete' as LocalModelAction);
  await wait(() => manager.getState().models[0].phase === 'deleting');
  expect(manager.getState().models[0].downloadedBytes).toBe(model.sizeBytes);
  release();
  await expect(deletion).rejects.toThrow('fixture_delete_failed');

  expect(manager.getState().models[0]).toMatchObject({
    phase: 'ready',
    downloadedBytes: model.sizeBytes,
  });
  await manager.shutdown();
});
