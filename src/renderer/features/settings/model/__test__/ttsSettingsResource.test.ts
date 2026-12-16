/** 中文：本地资源展示跟随 Service 声明，不在 UI 硬编码具体模型身份。 */
import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import { buildTtsSettingsState } from '../ttsSettingsModel';

it('把声明关联的真实资源快照交给卡片，不从 Provider 名称推断', () => {
  const snapshots = LOCAL_MODEL_CATALOG.map(model => ({ model, phase: 'missing' as const, downloadedBytes: 0, runtimeReady: true }));
  const result = buildTtsSettingsState({ settings: DEFAULT_SETTINGS, summaries: {}, drafts: {}, runtimeServiceKeys: [], localStatusByService: {}, localModels: { prompted: true, models: snapshots }, localLoading: false, loadingKeys: new Set() });
  const local = result.cards.find(card => card.source === 'local');
  expect(local).toHaveProperty('localSnapshot', snapshots.find(item => item.model.capability === 'tts'));
});
