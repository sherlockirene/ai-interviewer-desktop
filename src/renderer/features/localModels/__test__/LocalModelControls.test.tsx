// @vitest-environment jsdom
/** 中文：设置和状态栏操作仅提交部署意图，不修改能力选择。 */
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {within} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {LOCAL_MODEL_CATALOG} from 'shared/localModels/catalog';
afterEach(cleanup);
it('未部署提供下载入口，暂停可继续，取消只提交取消意图',async()=>{
 const module=await import('../LocalModelControls').catch(()=>null);expect(module?.LocalModelControls).toBeTypeOf('function');
 const Controls=module!.LocalModelControls; const onAction=vi.fn(); const view=render(<Controls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'missing',downloadedBytes:0}} onAction={onAction}/>);
 fireEvent.click(screen.getByRole('button',{name:/下载并部署|Download and deploy/}));expect(onAction).toHaveBeenCalledWith('local-kokoro','download');
 view.rerender(<Controls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'paused',downloadedBytes:10}} onAction={onAction}/>);
 expect(screen.getByRole('button',{name:/继续|Resume/})).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:/取消|Cancel/}));expect(onAction).toHaveBeenLastCalledWith('local-kokoro','cancel');
});
it('只有已部署模型显示删除入口，删除操作复用模型动作回调',async()=>{
 const {LocalModelControls}=await import('../LocalModelControls');const onAction=vi.fn();
 const {rerender}=render(<LocalModelControls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'ready',downloadedBytes:LOCAL_MODEL_CATALOG[0].sizeBytes}} onAction={onAction}/>);
 fireEvent.click(screen.getByRole('button',{name:/删除|Delete/}));
 expect(onAction).toHaveBeenCalledWith(LOCAL_MODEL_CATALOG[0].id,'delete');
 rerender(<LocalModelControls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'missing',downloadedBytes:0}} onAction={onAction}/>);
 expect(screen.queryByRole('button',{name:/删除|Delete/})).toBeNull();
 rerender(<LocalModelControls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'downloading',downloadedBytes:10}} onAction={onAction}/>);
 expect(screen.queryByRole('button',{name:/删除|Delete/})).toBeNull();
 rerender(<LocalModelControls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'deleting',downloadedBytes:LOCAL_MODEL_CATALOG[0].sizeBytes}} onAction={onAction}/>);
 expect(screen.getByText(/正在删除模型|Deleting model/)).toBeTruthy();
 expect(screen.queryByRole('button',{name:/删除|Delete/})).toBeNull();
});
it('取消后的未部署项不占底部状态栏',async()=>{
 const module=await import('../LocalModelDownloadBar').catch(()=>null);expect(module?.LocalModelDownloadBar).toBeTypeOf('function');
 const Bar=module!.LocalModelDownloadBar; const view=render(<Bar models={[{model:LOCAL_MODEL_CATALOG[0],phase:'missing',downloadedBytes:0}]} onAction={vi.fn()}/>);
 expect(view.container.textContent).toBe('');
});

it('下载任务折叠时只显示底栏短进度，不展开完整进度条',async()=>{
 const module=await import('../LocalModelDownloadBar');const Bar=module.LocalModelDownloadBar;
 render(<Bar models={[{model:LOCAL_MODEL_CATALOG[0],phase:'downloading',downloadedBytes:150000000}]} onAction={vi.fn()}/>);
 const indicator=screen.getByTestId('local-model-download-indicator');
 expect(indicator.querySelector('[data-testid="local-model-download-mini-progress"]')).not.toBeNull();
 expect(screen.queryByTestId('local-model-download-details')).toBeNull();
 expect(screen.queryByTestId('local-model-download-full-width')).toBeNull();
});

it('悬停详情列出活动模型并将暂停操作交给共享资源客户端',async()=>{
 const onAction=vi.fn();
 const module=await import('../LocalModelDownloadBar');const Bar=module.LocalModelDownloadBar;
 render(<Bar models={[
  {model:LOCAL_MODEL_CATALOG[0],phase:'downloading',downloadedBytes:150000000},
  {model:LOCAL_MODEL_CATALOG[1],phase:'queued',downloadedBytes:0},
 ]} onAction={onAction}/>);
 const indicator=screen.getByTestId('local-model-download-indicator');
 fireEvent.mouseEnter(indicator);
 const details=await screen.findByTestId('local-model-download-details');
 expect(details.textContent).toContain(LOCAL_MODEL_CATALOG[0].name);
 expect(details.textContent).toContain(LOCAL_MODEL_CATALOG[1].name);
 fireEvent.click(within(details).getAllByRole('button',{name:/暂停|Pause/})[0]);
 expect(onAction).toHaveBeenCalledWith(LOCAL_MODEL_CATALOG[0].id,'pause');
});

it('暂停任务可从悬停详情恢复，取消操作按模型身份提交',async()=>{
 const onAction=vi.fn();
 const module=await import('../LocalModelDownloadBar');const Bar=module.LocalModelDownloadBar;
 render(<Bar models={[{model:LOCAL_MODEL_CATALOG[0],phase:'paused',downloadedBytes:150000000}]} onAction={onAction}/>);
 fireEvent.mouseEnter(screen.getByTestId('local-model-download-indicator'));
 const details=await screen.findByTestId('local-model-download-details');
 fireEvent.click(within(details).getByRole('button',{name:/继续|Resume/}));
 fireEvent.click(within(details).getByRole('button',{name:/取消|Cancel/}));
 expect(onAction).toHaveBeenNthCalledWith(1,LOCAL_MODEL_CATALOG[0].id,'download');
 expect(onAction).toHaveBeenNthCalledWith(2,LOCAL_MODEL_CATALOG[0].id,'cancel');
 expect(within(details).getByRole('button',{name:/继续|Resume/}).className).toContain('local-model-action--primary');
 expect(within(details).getByRole('button',{name:/取消|Cancel/}).className).toContain('local-model-action--quiet');
});

it('点击状态指示可固定详情，Escape 收起详情',async()=>{
 const module=await import('../LocalModelDownloadBar');const Bar=module.LocalModelDownloadBar;
 render(<Bar models={[{model:LOCAL_MODEL_CATALOG[0],phase:'downloading',downloadedBytes:150000000}]} onAction={vi.fn()}/>);
 const indicator=screen.getByTestId('local-model-download-indicator');
 const trigger=within(indicator).getByRole('button');
 fireEvent.click(trigger);
 expect(await screen.findByTestId('local-model-download-details')).toBeTruthy();
 fireEvent.keyDown(trigger,{key:'Escape'});
 expect(screen.queryByTestId('local-model-download-details')).toBeNull();
});
it('运行库不可用时禁用部署按钮，避免下载后仍无法使用',async()=>{
 const {LocalModelControls}=await import('../LocalModelControls');const onAction=vi.fn();
 render(<LocalModelControls snapshot={{model:LOCAL_MODEL_CATALOG[3],phase:'missing',downloadedBytes:0,runtimeReady:false}} onAction={onAction}/>);
 const button=screen.getByRole('button',{name:/下载并部署|Download and deploy/});
 expect((button as HTMLButtonElement).disabled).toBe(true);fireEvent.click(button);expect(onAction).not.toHaveBeenCalled();
});

it('keeps deployment state in the card body and assigns consistent action variants',async()=>{
 const {LocalModelControls}=await import('../LocalModelControls');const onAction=vi.fn();
 const {container,rerender}=render(<LocalModelControls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'missing',downloadedBytes:0}} onAction={onAction}/>);
 expect(container.querySelector('[data-local-model-state]')?.textContent ?? '').toMatch(/未部署|Not deployed/);
 expect(container.querySelector('[data-testid="local-model-progress"]')).toBeNull();
 expect(screen.getByRole('button',{name:/下载并部署|Download and deploy/}).className).toContain('local-model-action--primary');
 rerender(<LocalModelControls snapshot={{model:LOCAL_MODEL_CATALOG[0],phase:'downloading',downloadedBytes:10}} onAction={onAction}/>);
 expect(container.querySelector('[data-local-model-state]')).toBeNull();
 expect(container.querySelector('[data-testid="local-model-progress"]')).not.toBeNull();
 expect(screen.getByRole('button',{name:/暂停|Pause/}).className).toContain('local-model-action--secondary');
 expect(screen.getByRole('button',{name:/取消|Cancel/}).className).toContain('local-model-action--quiet');
});
