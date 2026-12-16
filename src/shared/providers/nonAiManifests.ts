import {
  LOCAL_TTS_MODEL_VERSION,
  LOCAL_TTS_PROVIDER_ID,
  LOCAL_TTS_SERVICE_ID,
} from 'shared/tts/localTtsResources';
import type { NonAiProviderManifest } from './types';

export const NON_AI_PROVIDER_MANIFEST_LIST: readonly NonAiProviderManifest[] = [
  {
    id: LOCAL_TTS_PROVIDER_ID,
    domains: ['tts'],
    ttsServices: [
      {
        serviceId: LOCAL_TTS_SERVICE_ID,
        displayName: 'Kokoro',
        sources: ['local'],
        modelIdPattern: '^kokoro-v1_1$',
        fixedModel: LOCAL_TTS_SERVICE_ID,
        resourceVersion: LOCAL_TTS_MODEL_VERSION,
        resource: {
          modelId: LOCAL_TTS_PROVIDER_ID,
          version: LOCAL_TTS_MODEL_VERSION,
        },
        defaultVoiceId: '3',
        voices: [
          { id: '3', label: 'zf_001', previewLanguage: 'zh' },
          { id: '46', label: 'zf_079', previewLanguage: 'zh' },
          { id: '0', label: 'af_maple', previewLanguage: 'en' },
        ],
      },
    ],
    ui: { displayName: 'Kokoro 本地语音' },
  },
  {
    /** 中文：本地 OCR Provider 标识；不依赖用户密钥或 Server 计费。 */
    id: 'local-tesseract',
    /** 中文：本地 Tesseract 当前提供 OCR 能力。 */
    domains: ['ocr'],
    ocrSources: ['local'],
    ocrServices: [
      {
        serviceId: 'ocr',
        displayName: 'Tesseract',
        sources: ['local'],
        resource: {
          modelId: 'local-tesseract',
          version: 'eng-chi_sim-best-int-4.0.0',
        },
      },
    ],
    ui: {
      /** 中文：设置页展示的本地 OCR 名称。 */
      displayName: 'Tesseract OCR',
    },
  },
  {
    id: 'local-ppocr',
    domains: ['ocr'],
    ocrSources: ['local'],
    ocrServices: [
      {
        serviceId: 'ocr',
        displayName: 'PP-OCRv6 Small',
        sources: ['local'],
        fixedModel: 'pp-ocrv6-small',
        resource: { modelId: 'local-ppocr', version: 'v6-small-2026-10-25' },
      },
    ],
    ui: { displayName: 'PP-OCRv6 Small' },
  },
  {
    id: 'tencent-asr',
    domains: ['stt'],
    ui: {
      displayName: 'Tencent ASR',
      byokAdd: {
        fields: ['appId', 'secretId', 'secretKey'],
        validateType: 'stt',
        bindingPrefix: 'tencent',
        fieldLabels: {
          appId: 'Tencent AppID',
          secretId: 'Tencent SecretId',
          secretKey: 'Tencent SecretKey',
        },
      },
    },
  },
];
