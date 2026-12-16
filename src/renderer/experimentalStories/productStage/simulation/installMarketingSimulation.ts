import type { PreloadAPI } from 'preload/api';
import { createMarketingAccount } from './marketingAccount';
import { createMarketingAi } from './marketingAi';
import { createMarketingNative } from './marketingNative';
// 官网专用模拟装配：在 AppRoot 初始化前补全外部服务，卸载后恢复验收桥。
import { MARKETING_QUESTION_PNG } from './marketingQuestionImage';
import { createMarketingReviewPlan } from './marketingReviewPlan';

/** 安装离线成功路径，所有状态仅在当前 iframe 的内存中存活。 */
export async function installMarketingSimulation(target: Window) {
  const base = target.App;
  const account = await createMarketingAccount(base);
  const ai = createMarketingAi();
  const native = createMarketingNative(base);
  const reviewPlan = await createMarketingReviewPlan(
    base.reviewPlan,
    base.interviewReplay
  );
  const image = Uint8Array.from(atob(MARKETING_QUESTION_PNG), character =>
    character.charCodeAt(0)
  );
  const modelCatalog = {
    ok: true,
    models: ['qwen-plus', 'qwen-turbo', 'text-embedding-v3'],
    modelCatalogsByDomain: {
      ai: ['qwen-plus', 'qwen-turbo'],
      embedding: ['text-embedding-v3'],
    },
    modelCapabilities: {
      'qwen-plus': {
        contextWindowTokens: 131072,
        maxOutputTokens: 8192,
        inputModalities: ['text'],
        structuredOutput: 'json_schema',
        reasoning: {
          available: true,
          supported: true,
          control: 'toggle',
          defaultEnabled: false,
        },
      },
      'qwen-turbo': {
        contextWindowTokens: 131072,
        maxOutputTokens: 8192,
        inputModalities: ['text'],
        structuredOutput: 'json_schema',
      },
    },
  } satisfies Awaited<ReturnType<PreloadAPI['ai']['listProviderModels']>>;
  const bridge = {
    ...base,
    stt: native.stt,
    audioRecording: native.audioRecording,
    audioDevices: native.audioDevices,
    window: native.window,
    auth: account.auth,
    byokSecrets: account.byokSecrets,
    ai: {
      ...base.ai,
      ...ai.api,
      validateProvider: async () => structuredClone(modelCatalog),
      listProviderModels: async () => structuredClone(modelCatalog),
      validateProviderModel: async () => structuredClone(modelCatalog),
      /** 中文：营销模拟不启动 Embedding 请求，不接触宿主运行时任务。 */
      cancelEmbedding: async (
        /** 中文：与正式接口保持相同的活动请求身份参数。 */
        _requestKey: string
      ) => false,
    },
    reviewPlan,
    ocr: {
      captureScreenshot: async () => ({
        image,
        format: 'image/png',
        width: 640,
        height: 160,
        source: 'region',
      }),
      recognizeScreenshot: async () => ({
        text: '如何设计高并发场景下的缓存一致性方案？',
        blocks: [],
        createdAt: Date.now(),
        source: 'region',
      }),
      /** 中文：营销场景只返回内存演示结果，没有可取消的 OCR 请求。 */
      cancelRecognition: async () => false,
      resetScreenPermission: async () => ({ success: true }),
    },
  } satisfies PreloadAPI;
  if (target.App !== base) {
    ai.dispose();
    native.dispose();
    return () => undefined;
  }
  target.App = bridge;
  return () => {
    ai.dispose();
    native.dispose();
    if (target.App === bridge) target.App = base;
  };
}
