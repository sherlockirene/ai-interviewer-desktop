// @vitest-environment jsdom
/** 中文：正式 OCR 卡片共享本地标签/选择样式，部署动作不等于选择。 */
import {render,screen,fireEvent,cleanup} from '@testing-library/react';import {afterEach,expect,it,vi} from 'vitest';
import {LOCAL_MODEL_CATALOG} from 'shared/localModels/catalog';
const mocks=vi.hoisted(()=>({action:vi.fn(),getState:vi.fn()}));
vi.mock('renderer/features/localModels/useLocalModels',()=>({useLocalModels:()=>({state:mocks.getState(),action:mocks.action})}));
vi.mock('renderer/application/runtime/bootstrap/localModelsRuntime',()=>({getLocalModelsRuntime:()=>({getState:mocks.getState})}));
vi.mock('renderer/application/runtime/factories/capabilityAvailability',()=>({getRuntimeCapabilityAvailabilitySnapshot:()=>({providersByDomain:{ocr:['local-tesseract','local-ppocr']}})}));
import {useSettingsStore} from 'renderer/store/settings/useSettingsStore';
import {DEFAULT_SETTINGS} from 'renderer/store/settings/settingsStoreDefaults';
afterEach(cleanup);
it('renders both cards and changes the sole binding only on explicit ready selection',async()=>{
 const module=await import('renderer/features/settings/OcrProviderSection.container');
 expect(module?.OcrProviderSectionContainer).toBeTypeOf('function');
 const Component=module!.OcrProviderSectionContainer;
 useSettingsStore.setState(structuredClone(DEFAULT_SETTINGS));
 mocks.getState.mockReturnValue({prompted:true,models:LOCAL_MODEL_CATALOG.map(model=>({model,phase:'missing',downloadedBytes:0,runtimeReady:true}))});
 const {container,rerender}=render(<Component />);
 const small=()=>container.querySelector('[data-ocr-provider-id="local-ppocr"]')!;
 expect(small().textContent).toContain('PP-OCRv6 Small');expect(small().textContent).toContain('Local');
 const selectedBefore=useSettingsStore.getState().capabilitySelectionByDomain.ocr;
 const download=Array.from(small().querySelectorAll('button')).find(button=>button.textContent?.includes('Download'))!;
 fireEvent.click(download);expect(mocks.action).toHaveBeenCalledWith('local-ppocr','download');
 expect(useSettingsStore.getState().capabilitySelectionByDomain.ocr).toEqual(selectedBefore);
 expect(small().querySelector('button[data-capability-select]')).toBeNull();
 mocks.getState.mockReturnValue({prompted:true,models:LOCAL_MODEL_CATALOG.map(model=>({model,phase:'ready',downloadedBytes:model.sizeBytes,runtimeReady:true}))});
 rerender(<Component />);
 expect(small().getAttribute('tabindex')).toBe('0');
 fireEvent.click(small());
 const settings=useSettingsStore.getState();const binding=settings.capabilityBindingsById[settings.capabilitySelectionByDomain.ocr!.bindingId];
 expect(binding.providerId).toBe('local-ppocr');expect(small().getAttribute('data-selected')).toBe('true');
});
it('Local OCR 使用公共骨架和部署模块，不组合凭据与试听', async () => {
 const {OcrProviderSection}=await import('../OcrProviderSection');
 const model=LOCAL_MODEL_CATALOG.find(item=>item.id==='local-ppocr')!;
 const onModelAction=vi.fn();
 const {container}=render(<OcrProviderSection cards={[{key:'fixture',providerId:model.id,name:model.name,selected:false,canSelect:false,snapshot:{model,phase:'missing',downloadedBytes:0,runtimeReady:true}}]} onSelect={vi.fn()} onModelAction={onModelAction}/>);
 expect(container.querySelector('article.capability-card')).not.toBeNull();
 expect(container.querySelector('.capability-deployment')).not.toBeNull();
 expect(container.querySelector('.capability-voice')).toBeNull();
 expect(container.querySelector('[data-field-id="credential"]')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:/Download|下载/}));
 expect(onModelAction).toHaveBeenCalledWith('local-ppocr','download');
});
it('已部署模型的删除入口进入更多菜单，不混入部署主操作', async () => {
 const {OcrProviderSection}=await import('../OcrProviderSection');
 const model=LOCAL_MODEL_CATALOG.find(item=>item.id==='local-ppocr')!;const onModelAction=vi.fn();
 const {container}=render(<OcrProviderSection cards={[{key:'ready',providerId:model.id,name:model.name,selected:true,canSelect:true,snapshot:{model,phase:'ready',downloadedBytes:model.sizeBytes,runtimeReady:true}}]} onSelect={vi.fn()} onModelAction={onModelAction}/>);
 expect(container.querySelector('.capability-deployment button[data-destructive]')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:/More actions|更多操作/}));
 fireEvent.click(screen.getByRole('menuitem',{name:/Delete|删除/}));
 expect(onModelAction).toHaveBeenCalledWith(model.id,'delete');
});
