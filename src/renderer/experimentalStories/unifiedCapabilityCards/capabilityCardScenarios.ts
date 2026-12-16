/** 中文：当前与未来能力组合的完整展示夹具，模型名只在数据中出现。 */
import type {
  CapabilityDomain,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import { previewVariant } from './capabilityCardPreviewData';
import {
  DOMAIN_LABELS,
  PREVIEW_ACTIONS,
  SOURCE_LABELS,
  previewDeployment,
} from './capabilityCardPreviewData';
import type {
  CapabilityCardScenario,
  CardAccess,
  CardCommonView,
} from './capabilityCardTypes';

const TITLES: Record<CapabilityDomain, Record<CapabilitySource, string>> = {
  ai: {
    byok: '阿里云 DashScope',
    server: '阿里云 DashScope',
    local: '本地文本引擎',
  },
  embedding: {
    byok: '阿里云 DashScope',
    server: '阿里云 DashScope',
    local: '本地向量引擎',
  },
  stt: { byok: '腾讯云 ASR', server: '腾讯云 ASR', local: 'Sherpa Zipformer' },
  tts: {
    byok: '阿里云 DashScope',
    server: '阿里云 DashScope',
    local: 'Kokoro',
  },
  ocr: {
    byok: '云端 OCR 服务',
    server: '云端 OCR 服务',
    local: 'PP-OCRv6 Small',
  },
};
const MODELS: Record<CapabilityDomain, string[]> = {
  ai: ['qwen3.7-plus', 'qwen-flash'],
  embedding: ['text-embedding-v4', 'text-embedding-v3'],
  stt: [],
  tts: ['qwen3-tts-flash', 'qwen3-tts-flash-2025-11-27'],
  ocr: ['ocr-standard', 'ocr-fast'],
};

const LOCAL_MODEL_LABELS: Partial<Record<CapabilityDomain, string>> = {
  ai: 'small-chat-4b · 扩展示例',
  embedding: 'small-embedding-v1 · 扩展示例',
};

function sourceAccess(
  /** 中文：夹具当前使用的来源。 */ source: CapabilitySource,
  /** 中文：不带本地模型管理器能力域限制的资源体积。 */ size: string,
  /** 中文：既有业务是否已按凭据分组，分组后的卡片只展示摘要。 */ groupedCredential: boolean
): CardAccess {
  if (source === 'local')
    return { kind: 'local', deployment: previewDeployment('ready', size) };
  if (source === 'server') return { kind: 'server' };
  if (groupedCredential)
    return {
      kind: 'byok',
      credential: {
        kind: 'value',
        id: 'credential',
        label: '凭据',
        value: '工作账号 · ••••8e91',
        actions: [PREVIEW_ACTIONS.edit],
      },
    };
  return {
    kind: 'byok',
    credential: {
      kind: 'choice',
      id: 'credential',
      label: '凭据',
      value: 'work',
      options: [
        { value: 'work', label: '工作账号 · ••••8e91' },
        { value: 'personal', label: '个人账号 · ••••3c42' },
      ],
      actions: [PREVIEW_ACTIONS.edit],
    },
  };
}

/** 中文：场景投影负责来源/能力组合；纯卡片不比较能力域或模型名称。 */
export function previewScenario(
  /** 中文：示例能力域，仅用于投影字段和画廊分组。 */ domain: CapabilityDomain,
  /** 中文：首次展示来源。 */ initialSource: CapabilitySource,
  /** 中文：此示例声明的可用来源。 */ sources: readonly CapabilitySource[] = [
    initialSource,
  ],
  /** 中文：独立演示卡片身份。 */ key = `${domain}-${initialSource}`
): CapabilityCardScenario {
  const variants: CapabilityCardScenario['variants'] = {};
  for (const source of sources) {
    const common: CardCommonView = {
      id: key,
      title: TITLES[domain][source],
      subtitle:
        domain === 'stt'
          ? source === 'local'
            ? '离线识别'
            : '持续识别'
          : domain === 'tts' && source !== 'local'
            ? 'Qwen TTS'
            : undefined,
      sourceOptions: sources.map(value => ({
        value,
        label: SOURCE_LABELS[value],
      })),
      selection: { selected: false, visible: true },
      fields:
        source === 'local' && LOCAL_MODEL_LABELS[domain]
          ? [
              {
                kind: 'value',
                id: 'model',
                label: '模型',
                value: LOCAL_MODEL_LABELS[domain] ?? '',
              },
            ]
          : source === 'local' || !MODELS[domain].length
            ? []
            : [
                {
                  kind: 'catalog',
                  id: 'model',
                  label: '模型',
                  value: MODELS[domain][0],
                  options: MODELS[domain],
                },
              ],
      access: sourceAccess(
        source,
        domain === 'tts'
          ? '406.9 MiB'
          : domain === 'stt'
            ? '160.0 MiB'
            : domain === 'ai'
              ? '512.0 MiB'
              : domain === 'embedding'
                ? '134.0 MiB'
                : '29.7 MiB',
        domain === 'stt'
      ),
      status:
        source === 'local' ? undefined : { label: '服务可用', tone: 'success' },
      footnote: source === 'byok' ? '最近验证 · 今天 09:42' : undefined,
      menuActions:
        source === 'local'
          ? [PREVIEW_ACTIONS.delete]
          : source === 'byok'
            ? [
                ...(['ai', 'embedding'].includes(domain)
                  ? [PREVIEW_ACTIONS.copy]
                  : []),
                ...(domain === 'stt' ? [] : [PREVIEW_ACTIONS.deleteCredential]),
              ]
            : [],
    };
    variants[source] =
      domain === 'tts'
        ? {
            ...common,
            domain: 'tts',
            voice: {
              field: {
                kind: 'choice',
                id: 'voice',
                label: '音色',
                value: source === 'local' ? '3' : 'Cherry',
                options:
                  source === 'local'
                    ? [
                        { value: '3', label: '中文音色 · zf_001' },
                        { value: '0', label: '英文音色 · af_maple' },
                      ]
                    : [
                        { value: 'Cherry', label: 'Cherry' },
                        { value: 'Serena', label: 'Serena' },
                      ],
              },
              preview: PREVIEW_ACTIONS.preview,
            },
          }
        : { ...common, domain };
  }
  return { key, category: DOMAIN_LABELS[domain], initialSource, variants };
}

const text = previewScenario('ai', 'byok', ['byok', 'server']);
previewVariant(text, 'byok').selection.selected = true;
const localVoice = previewScenario('tts', 'local');
previewVariant(localVoice, 'local').selection.selected = true;
const missingOcr = previewScenario('ocr', 'local');
previewVariant(missingOcr, 'local').access = {
  kind: 'local',
  deployment: previewDeployment('missing'),
};
previewVariant(missingOcr, 'local').selection.visible = false;
previewVariant(missingOcr, 'local').menuActions = [];

export const CURRENT_SCENARIOS = [
  text,
  previewScenario('embedding', 'server', ['byok', 'server']),
  previewScenario('stt', 'byok', ['byok', 'server']),
  previewScenario('tts', 'server', ['byok', 'server']),
  localVoice,
  missingOcr,
];
export const SOURCE_MATRIX_SCENARIOS = (
  ['ai', 'embedding', 'stt', 'tts', 'ocr'] as const
).flatMap(domain =>
  (['byok', 'server', 'local'] as const).map(source =>
    previewScenario(domain, source)
  )
);
export const SOURCE_SWITCH_SCENARIO = previewScenario(
  'ocr',
  'byok',
  ['byok', 'server', 'local'],
  'future-switch'
);

export const LONG_CATALOG_SCENARIO = previewScenario(
  'ai',
  'byok',
  ['byok'],
  'long-catalog'
);
LONG_CATALOG_SCENARIO.category = '长名称与可搜索目录';
previewVariant(LONG_CATALOG_SCENARIO).title =
  '自定义服务 · 团队研发环境与模型网关';
previewVariant(LONG_CATALOG_SCENARIO).fields = [
  {
    kind: 'catalog',
    id: 'model',
    label: '模型',
    value: 'model-00',
    options: Array.from(
      { length: 36 },
      (_, index) => `model-${String(index).padStart(2, '0')}`
    ),
  },
];

export const DEPLOYMENT_SCENARIOS = [
  'missing',
  'queued',
  'downloading',
  'paused',
  'verifying',
  'ready',
  'deleting',
  'failed',
].map(phase => {
  const scenario = previewScenario(
    'ocr',
    'local',
    ['local'],
    `resource-${phase}`
  );
  const view = previewVariant(scenario, 'local');
  view.access = { kind: 'local', deployment: previewDeployment(phase) };
  view.selection = { selected: phase === 'ready', visible: phase === 'ready' };
  view.menuActions = phase === 'ready' ? [PREVIEW_ACTIONS.delete] : [];
  scenario.category = previewDeployment(phase).status.label;
  return scenario;
});
