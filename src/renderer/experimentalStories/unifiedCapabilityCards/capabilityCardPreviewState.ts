import {
  PREVIEW_ACTIONS,
  previewDeployment,
} from './capabilityCardPreviewData';
/** 中文：仅用于画廊的内存意图适配；绝不接触真实设置或 Provider。 */
import type {
  CapabilityCardIntent,
  CapabilityCardView,
} from './capabilityCardTypes';

/** 中文：演示变更字段或资源快照，真实业务接入时替换为既有回调。 */
export function applyPreviewIntent(
  /** 中文：当前卡片的完整合法投影。 */ view: CapabilityCardView,
  /** 中文：用户从共享控件提交的精确意图。 */ intent: CapabilityCardIntent
): CapabilityCardView {
  if (intent.type === 'field') {
    if (
      view.access.kind === 'byok' &&
      view.access.credential?.id === intent.fieldId
    )
      return {
        ...view,
        access: {
          ...view.access,
          credential: { ...view.access.credential, value: intent.value },
        },
      };
    if (view.domain === 'tts' && view.voice?.field.id === intent.fieldId)
      return {
        ...view,
        voice: {
          ...view.voice,
          field: { ...view.voice.field, value: intent.value },
        },
      };
    return {
      ...view,
      fields: view.fields.map(field =>
        field.id === intent.fieldId ? { ...field, value: intent.value } : field
      ),
    };
  }
  if (intent.type !== 'action') return view;
  if (view.voice && ['preview', 'stop'].includes(intent.actionId))
    return {
      ...view,
      voice: {
        ...view.voice,
        preview:
          intent.actionId === 'preview'
            ? PREVIEW_ACTIONS.stop
            : PREVIEW_ACTIONS.preview,
        statusLabel:
          intent.actionId === 'preview' ? '正在试听 · 演示状态' : undefined,
      },
    };
  if (view.access.kind === 'local' && view.access.deployment) {
    const phases: Record<string, string> = {
      download: 'downloading',
      resume: 'downloading',
      retry: 'downloading',
      pause: 'paused',
      cancel: 'missing',
      delete: 'missing',
    };
    const phase = phases[intent.actionId];
    if (!phase) return view;
    return {
      ...view,
      selection: { selected: false, visible: false },
      access: {
        ...view.access,
        deployment: previewDeployment(phase, view.access.deployment.sizeLabel),
      },
      menuActions: [],
    };
  }
  if (view.access.kind === 'local' && intent.actionId === 'authorize')
    return {
      ...view,
      access: {
        kind: 'local',
        authorization: {
          status: { label: '系统授权可用 · 演示状态', tone: 'success' },
        },
      },
    };
  return view;
}
