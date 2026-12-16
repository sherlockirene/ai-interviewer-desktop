import { previewVariant } from './capabilityCardPreviewData';
import {
  PREVIEW_ACTIONS,
  previewDeployment,
} from './capabilityCardPreviewData';
import { previewScenario } from './capabilityCardScenarios';
/** 中文：配置失效、系统授权和会话锁定等状态夹具，不使用模型名称判断 UI。 */
import type { CapabilityCardScenario } from './capabilityCardTypes';

const invalid = previewScenario(
  'ai',
  'byok',
  ['byok', 'server'],
  'selected-invalid'
);
invalid.category = '已选择 · 凭据失效';
previewVariant(invalid, 'byok').selection.selected = true;
previewVariant(invalid, 'byok').status = {
  label: '凭据需要重新验证',
  tone: 'warning',
  detail: '凭据验证未通过。请检查凭据与服务地址后重新验证；当前选择会保留。',
};
previewVariant(invalid, 'byok').footerActions = [PREVIEW_ACTIONS.refresh];

const empty = previewScenario('ai', 'byok', ['byok'], 'empty-catalog');
empty.category = '模型目录为空';
previewVariant(empty, 'byok').fields = [
  { kind: 'catalog', id: 'model', label: '模型', value: '', options: [] },
];
previewVariant(empty, 'byok').status = {
  label: '尚无可用模型',
  tone: 'warning',
};
previewVariant(empty, 'byok').footerActions = [PREVIEW_ACTIONS.refresh];

const stale = previewScenario('embedding', 'byok', ['byok'], 'stale-model');
stale.category = '已保存模型暂不可用';
previewVariant(stale, 'byok').fields = [
  {
    kind: 'catalog',
    id: 'model',
    label: '模型',
    value: 'previous-embedding',
    options: ['text-embedding-v4'],
    unavailable: true,
  },
];
previewVariant(stale, 'byok').status = {
  label: '当前模型不在服务目录中',
  tone: 'warning',
};

const permission = previewScenario(
  'stt',
  'local',
  ['local'],
  'system-permission'
);
permission.category = '系统内置 · 无下载模块';
previewVariant(permission, 'local').title = 'macOS Speech';
previewVariant(permission, 'local').subtitle = '系统语音识别';
previewVariant(permission, 'local').menuActions = [];
previewVariant(permission, 'local').access = {
  kind: 'local',
  authorization: {
    status: { label: '需要语音识别授权', tone: 'warning' },
    action: {
      id: 'authorize',
      label: '打开设置',
      variant: 'secondary',
      icon: 'external',
    },
  },
};

const locked = previewScenario(
  'stt',
  'server',
  ['byok', 'server'],
  'session-locked'
);
locked.category = '会话进行中';
previewVariant(locked, 'server').selection = {
  selected: true,
  visible: true,
  disabled: true,
  reason: '识别进行中，暂不能切换服务',
};
previewVariant(locked, 'server').sourceOptions = previewVariant(
  locked,
  'server'
).sourceOptions.map(option => ({
  ...option,
  disabled: true,
}));

const unavailable = previewScenario(
  'ocr',
  'local',
  ['local'],
  'runtime-unavailable'
);
unavailable.category = '本平台运行库不可用';
previewVariant(unavailable, 'local').selection.visible = false;
previewVariant(unavailable, 'local').menuActions = [];
previewVariant(unavailable, 'local').access = {
  kind: 'local',
  deployment: {
    ...previewDeployment('missing'),
    status: { label: '当前平台暂不支持此运行库', tone: 'warning' },
    actions: [{ ...PREVIEW_ACTIONS.download, disabled: true }],
  },
};

const preparing = previewScenario('tts', 'byok', ['byok'], 'voice-preparing');
preparing.category = '正在准备试听';
const preparingView = previewVariant(preparing);
if (preparingView.voice) {
  preparingView.voice.preview = { ...PREVIEW_ACTIONS.preview, pending: true };
  preparingView.voice.statusLabel = '正在准备试听';
}

export const EXCEPTION_SCENARIOS: readonly CapabilityCardScenario[] = [
  invalid,
  empty,
  stale,
  permission,
  locked,
  unavailable,
  preparing,
];
