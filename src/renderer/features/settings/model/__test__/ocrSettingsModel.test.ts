/** 中文：部署不会修改选择；新安装无默认 OCR 选择，只有正式 Binding 才显示选中。 */
import {expect,it} from 'vitest';
import {DEFAULT_SETTINGS} from 'renderer/store/settings/settingsStoreDefaults';
import {LOCAL_MODEL_CATALOG} from 'shared/localModels/catalog';
it('does not select missing OCR resources and prepares a Small binding only when ready',async()=>{
 const module=await import('../ocrSettingsModel').catch(()=>null);
 expect(module?.buildOcrSettingsState).toBeTypeOf('function');
 const settings=structuredClone(DEFAULT_SETTINGS);
 const state={prompted:true,models:LOCAL_MODEL_CATALOG.map(model=>({model,phase:'missing' as const,downloadedBytes:0,runtimeReady:true}))};
 const input={settings,localModels:state,runtimeAvailableProviders:['local-tesseract','local-ppocr']};
 const missing=module!.buildOcrSettingsState(input);
 expect(missing.cards.map(card=>[card.name,card.selected,card.canSelect])).toEqual([['Tesseract',false,false],['PP-OCRv6 Small',false,false]]);
 expect(Object.values(missing.bindings).filter(Boolean)).toEqual([]);
 const ready=module!.buildOcrSettingsState({...input,localModels:{...state,models:state.models.map(item=>({...item,phase:'ready' as const}))}});
 const small=ready.cards[1];expect(small.canSelect).toBe(true);
 expect(ready.bindings[small.key]).toMatchObject({domain:'ocr',providerId:'local-ppocr',serviceId:'ocr',source:'local',modelId:'pp-ocrv6-small',validation:'valid'});
 expect(settings.capabilitySelectionByDomain.ocr).toBeUndefined();
 const selected=module!.buildOcrSettingsState({...input,settings:{...settings,capabilitySelectionByDomain:{...settings.capabilitySelectionByDomain,ocr:{domain:'ocr',bindingId:ready.bindings[small.key]!.bindingId}}},localModels:{...state,models:state.models.map(item=>({...item,phase:'ready' as const}))}});
 expect(selected.cards[1].selected).toBe(true);
 expect(module!.buildOcrSettingsState({...input,localModels:{...state,models:state.models.map(item=>({...item,phase:'ready' as const,runtimeReady:false}))}}).cards.every(card=>!card.canSelect)).toBe(true);
});
it('applies the same resource gate to a third declared local provider',async()=>{
 const {buildOcrSettingsState}=await import('../ocrSettingsModel');
 const input={settings:DEFAULT_SETTINGS,localModels:{prompted:true,models:[]},runtimeAvailableProviders:['fixture-ocr'],services:[{providerId:'fixture-ocr',serviceId:'scan',displayName:'Fixture',sources:['local'] as const,resource:{modelId:'third-data',version:'v2'}}]};
 expect(buildOcrSettingsState(input).cards[0].canSelect).toBe(false);
});
