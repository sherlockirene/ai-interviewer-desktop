import type { VideoStoryManifest } from '../contracts/VideoStoryManifest';
import { BYOK_STORY_STAGES } from './byokStoryStages';

/** E06 独立 Story 清单；只描述本集状态和可定位的真实产品锚点。 */
export const byokV1Manifest = {
  id: 'interview.byok.v1',
  version: 1,
  title: '用自己的 API Key 选择 AI 模型',
  stateIds: BYOK_STORY_STAGES,
  anchors: [
    'home-settings-entry',
    'settings-provider-nav',
    'credential-add',
    'credential-provider',
    'credential-api-key',
    'credential-submit',
    'provider-model-select',
    'pending-question',
    'pending-send',
    'answer-area',
    'token-usage',
    'byok-opening-copy',
  ],
  formats: ['landscape', 'vertical'],
  canvas: { width: 1680, height: 980 },
} as const satisfies VideoStoryManifest;
