// @vitest-environment jsdom
// 正式验收保留失败语义，只有官网安装成功路径；退出恢复原桥。
import { expect, it } from 'vitest';
import { installFullApplicationAcceptanceRuntime } from 'renderer/dev/storybook/fullApplicationAcceptanceRuntime';
import { installMarketingSimulation } from '../installMarketingSimulation';

it('adds working AI, credentials, OCR and plan persistence only inside marketing', async () => {
  const restoreBase = await installFullApplicationAcceptanceRuntime(window);
  const original = window.App;
  const restore = await installMarketingSimulation(window);
  const credential = await window.App.byokSecrets.resolveAiRuntimeCredential('aliyun','storybook-dashscope','','default');
  expect(credential.apiKey).toBeTruthy();
  expect(await window.App.ai.validateProvider('aliyun')).toMatchObject({ok:true});
  const cancelEmbedding = Reflect.get(window.App.ai, 'cancelEmbedding');
  expect(cancelEmbedding).toBeTypeOf('function');
  await expect(cancelEmbedding('marketing-no-active-request')).resolves.toBe(false);
  await expect(
    window.App.ocr.cancelRecognition('marketing-no-active-request')
  ).resolves.toBe(false);
  const screenshot = await window.App.ocr.captureScreenshot();
  expect(screenshot?.image.byteLength).toBeGreaterThan(4);
  const sourceCard = (await window.App.interviewReplay.listCards('demo-platform-b-backend-001'))[0];
  expect(await window.App.reviewPlan.getPracticeCard(sourceCard.cardId)).toMatchObject({questionText:sourceCard.questionText});
  const plan = (await window.App.reviewPlan.listPlans())[0];
  const bundle = await window.App.reviewPlan.getCurrentPlanBundle(plan.id);
  await window.App.reviewPlan.archivePlan(plan.id,Date.now());
  expect(await window.App.reviewPlan.listPlans()).not.toContainEqual(expect.objectContaining({id:plan.id}));
  await window.App.reviewPlan.restorePlan(plan.id,Date.now());
  expect(await window.App.reviewPlan.getCurrentPlanBundle(plan.id)).toMatchObject({plan:{status:bundle.plan.status}});
  restore();
  expect(window.App).toBe(original);
  await expect(window.App.ai.executeAiTask({question:'test'})).rejects.toMatchObject({code:'provider_not_configured'});
  restoreBase();
});

it('supports recording, file transcription and window controls without native APIs', async () => {
  const restoreBase=await installFullApplicationAcceptanceRuntime(window);
  const restore=await installMarketingSimulation(window);
  try {
    expect(await window.App.audioDevices.listInputDevices()).toHaveLength(1);
    expect(await window.App.stt.listInputDevices()).toHaveLength(1);
    expect(await window.App.audioRecording.start({})).toHaveProperty('path');
    expect(window.App.audioRecording.getState()).toBe('running');
    expect(await window.App.audioRecording.stop()).toMatchObject({captured:true});
    expect(await window.App.stt.transcribeBoundAudio({requestId:'demo',storageRef:'demo.wav',route:{domain:'stt',providerId:'macos',serviceId:'macos-native',source:'local',selectionKey:'demo-stt',fallbackReason:null,executionKind:'local_session',mode:'continuous_stream',audioSource:'recording'}})).toMatchObject({requestId:'demo',text:expect.any(String)});
    await window.App.window.setOpacity(0.8);
    expect(await window.App.window.getOpacity()).toBe(0.8);
  } finally {restore();restoreBase();}
});

it('keeps account and credential management local and usable after edits', async () => {
  const restoreBase=await installFullApplicationAcceptanceRuntime(window);
  const restore=await installMarketingSimulation(window);
  try {
    expect(await window.App.auth.getProfile()).toMatchObject({email:'demo@interviewpod.example'});
    await window.App.byokSecrets.createProfile('演示档案');
    await window.App.byokSecrets.createCredentialPayload('aliyun','demo-key',{apiKey:'demo-value'},{label:'演示凭据'},'演示档案');
    expect(await window.App.byokSecrets.listCredentialSummaries('aliyun','演示档案')).toContainEqual(expect.objectContaining({credentialId:'demo-key',label:'演示凭据'}));
    await window.App.byokSecrets.removeCredential('aliyun','demo-key','演示档案');
    expect(await window.App.byokSecrets.listCredentialSummaries('aliyun','演示档案')).toEqual([]);
  } finally {restore();restoreBase();}
});

it('retains valid AI and embedding selections after authenticated catalog refresh', async () => {
  const {syncProviderCatalogOnAuthenticated}=await import('renderer/application/domain/auth/authSession/providerCatalogSync');
  const {useSettingsStore}=await import('renderer/store/settings/useSettingsStore');
  const restoreBase=await installFullApplicationAcceptanceRuntime(window);
  const restore=await installMarketingSimulation(window);
  try {
    await syncProviderCatalogOnAuthenticated({catalog:await window.App.auth.getProviderCatalog(),settings:useSettingsStore.getState(),getLatestSettings:()=>useSettingsStore.getState(),authenticatedUserId:'marketing-demo',listProviderModels:window.App.ai.listProviderModels,resolveByokApiKey:async()=> 'demo',resolveByokCredentialId:async()=> 'storybook-dashscope'});
    const state=useSettingsStore.getState();
    for(const domain of ['ai','embedding'] as const){
      const selection=state.capabilitySelectionByDomain[domain];
      expect(selection,domain).toBeTruthy();
      expect(state.capabilityBindingsById[selection!.bindingId].validation,domain).toBe('valid');
    }
  } finally {restore();restoreBase();}
});
