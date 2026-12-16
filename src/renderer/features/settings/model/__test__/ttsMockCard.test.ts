/** 中文：独立 Mock 服务必须出现在正式设置投影，并冻结 Mock 路由身份。 */
import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { buildTtsSettingsState } from '../ttsSettingsModel';
import { createAiCapabilityRuntime } from 'preload/ai/aiCapabilityRuntime';
it('真实与 Mock 卡片分开显示且 Mock 只能选择 Server',()=>{
 const settings=structuredClone(DEFAULT_SETTINGS);
 settings.serverManagedProvidersByDomain.tts=['aliyun','aliyun-mock'];
 settings.capabilityModelCatalogs.tts={aliyun:{server:['qwen3-tts-flash']},'aliyun-mock':{server:['qwen3-tts-flash']}};
 const view=buildTtsSettingsState({settings,summaries:{},drafts:{},runtimeServiceKeys:['aliyun:qwen-tts','aliyun-mock:qwen-tts'],localStatusByService:{},localLoading:false,loadingKeys:new Set()});
 const card=view.cards.find(c=>c.providerId==='aliyun-mock');
 expect(card).toMatchObject({name:'阿里云 Mock（本地测试）',source:'server',canSelect:true,sourceCapabilities:{byok:false,server:true}});
 expect(view.cards.some(c=>c.providerId==='aliyun')).toBe(true);
 expect(view.routes[card!.key]).toMatchObject({providerId:'aliyun-mock',serviceId:'qwen-tts',source:'server',model:'qwen3-tts-flash'});
 const runtime=createAiCapabilityRuntime();
 expect(runtime.ttsProviderRegistry.has({providerId:'aliyun-mock',serviceId:'qwen-tts'})).toBe(true);
});
