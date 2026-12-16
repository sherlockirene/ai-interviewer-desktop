/** 中文：可本地化的实验数据和资源阶段夹具，不读取用户配置或磁盘。 */
import type {
  CapabilityDomain,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import type {
  CapabilityCardCopy,
  CapabilityCardScenario,
  CapabilityCardView,
  CardAction,
  CardDeployment,
} from './capabilityCardTypes';

/** 中文：夹具缺少声明来源时立即报错，避免以空卡片掩盖错误。 */
export function previewVariant(
  /** 中文：具有完整来源投影的演示场景。 */ scenario: CapabilityCardScenario,
  /** 中文：缺省读取初始来源。 */ source: CapabilitySource = scenario.initialSource
): CapabilityCardView {
  const view = scenario.variants[source];
  if (!view) throw new Error('preview_source_missing');
  return view;
}

export const CARD_COPY: CapabilityCardCopy = {
  select: '选择',
  selected: '已选择',
  source: '能力来源',
  more: '更多操作',
  modelPlaceholder: '选择模型',
  searchPlaceholder: '搜索模型',
  noResults: '没有匹配模型',
  details: '查看原因',
};
export const GALLERY_COPY = {
  note: '隔离视觉预览 · 操作仅改变演示数据',
  future: '扩展矩阵为视觉夹具，不代表服务已接入',
  feedback: '点击选择、切换来源或展开操作，查看同一组件的交互。',
};
export const SOURCE_LABELS: Record<CapabilitySource, string> = {
  byok: 'BYOK',
  server: 'Server',
  local: '本地',
};
export const DOMAIN_LABELS: Record<CapabilityDomain, string> = {
  ai: '文本模型',
  embedding: 'Embedding',
  stt: '语音转文本',
  tts: '文本转语音',
  ocr: '截图识字 · OCR',
};

/** 中文：夹具动作声明只提供显示属性；实际业务动作仍留在既有流程。 */
export const PREVIEW_ACTIONS: Readonly<Record<string, CardAction>> = {
  copy: { id: 'copy', label: '复制密钥', icon: 'copy', variant: 'quiet' },
  deleteCredential: {
    id: 'delete-credential',
    label: '删除当前凭据',
    icon: 'trash',
    destructive: true,
    variant: 'quiet',
  },
  download: {
    id: 'download',
    label: '下载并部署',
    variant: 'primary',
    icon: 'download',
  },
  pause: { id: 'pause', label: '暂停', variant: 'secondary', icon: 'pause' },
  resume: { id: 'resume', label: '继续', variant: 'primary', icon: 'play' },
  cancel: { id: 'cancel', label: '取消', variant: 'quiet' },
  retry: { id: 'retry', label: '重试', variant: 'primary', icon: 'refresh' },
  delete: {
    id: 'delete',
    label: '删除本地模型',
    variant: 'quiet',
    icon: 'trash',
    destructive: true,
  },
  edit: { id: 'edit', label: '编辑凭据', variant: 'secondary', icon: 'edit' },
  refresh: {
    id: 'refresh',
    label: '重新验证',
    variant: 'secondary',
    icon: 'refresh',
  },
  preview: {
    id: 'preview',
    label: '试听音色',
    variant: 'secondary',
    icon: 'play',
  },
  stop: { id: 'stop', label: '停止试听', variant: 'secondary', icon: 'stop' },
};

/** 中文：资源状态与允许动作的演示投影，供所有能力域复用。 */
export function previewDeployment(
  /** 中文：八种公共部署状态之一。 */ phase: string,
  /** 中文：资源大小的安全显示文本。 */ sizeLabel = '29.7 MiB'
): CardDeployment {
  const labels: Record<string, string> = {
    missing: '未部署 · 下载后即可选择',
    queued: '等待下载',
    downloading: '正在下载',
    paused: '下载已暂停',
    verifying: '正在校验资源',
    ready: '已部署',
    deleting: '正在删除模型',
    failed: '下载失败',
  };
  const actions: Record<string, readonly CardAction[]> = {
    missing: [PREVIEW_ACTIONS.download],
    queued: [PREVIEW_ACTIONS.pause, PREVIEW_ACTIONS.cancel],
    downloading: [PREVIEW_ACTIONS.pause, PREVIEW_ACTIONS.cancel],
    paused: [PREVIEW_ACTIONS.resume, PREVIEW_ACTIONS.cancel],
    verifying: [PREVIEW_ACTIONS.cancel],
    ready: [],
    deleting: [],
    failed: [PREVIEW_ACTIONS.retry],
  };
  const hasProgress = ['downloading', 'paused'].includes(phase);
  return {
    phase,
    sizeLabel,
    status: {
      label: labels[phase] ?? phase,
      tone:
        phase === 'ready'
          ? 'success'
          : ['failed', 'paused'].includes(phase)
            ? 'warning'
            : 'neutral',
    },
    actions: actions[phase] ?? [],
    ...(hasProgress
      ? {
          progress: {
            value: 42,
            max: 100,
            label: `${(Number.parseFloat(sizeLabel) * 0.42).toFixed(1)} / ${sizeLabel} · 42%`,
          },
        }
      : {}),
  };
}
