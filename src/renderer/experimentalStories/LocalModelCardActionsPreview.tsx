// 中文：用隔离的演示状态预览本地模型卡片，不调用真实部署或设置服务。
import { Check, Download, Pause, Play, X } from 'lucide-react';
import { useState } from 'react';
import './localModelCardActionsPreview.css';

type PreviewPhase =
  | 'missing'
  | 'downloading'
  | 'paused'
  | 'failed'
  | 'ready'
  | 'selected';

type PreviewAction = 'download' | 'pause' | 'cancel' | 'select';

/** 中文：单张演示卡片的展示信息，不连接模型注册表或本地资源服务。 */
interface LocalModelPreviewCardData {
  /** 中文：用于 Storybook 和测试定位卡片的稳定标识。 */
  readonly id: string;
  /** 中文：界面展示的模型名称。 */
  readonly name: string;
  /** 中文：模型所属的 AI 能力分类。 */
  readonly capability: string;
  /** 中文：面向用户的一句话用途说明。 */
  readonly description: string;
  /** 中文：静态演示展示的模型资源大小。 */
  readonly size: string;
  /** 中文：卡片初始展示的部署和选择状态。 */
  readonly initialPhase: PreviewPhase;
  /** 中文：下载状态示例进度百分比，非真实下载数据。 */
  readonly initialProgress?: number;
}

/** 中文：本地演示中每张卡片可独立变化的状态。 */
interface LocalModelPreviewCardState {
  /** 中文：当前演示的部署或选择状态。 */
  readonly phase: PreviewPhase;
  /** 中文：当前演示进度，不代表磁盘上的真实字节数。 */
  readonly progress: number;
}

/** 中文：六个示例覆盖未部署、传输中、暂停、失败、可选和已选状态。 */
const PREVIEW_CARDS: readonly LocalModelPreviewCardData[] = [
  {
    id: 'tesseract-missing',
    name: 'Tesseract',
    capability: '截图识字 · OCR',
    description: '在本机离线识别截图内容，无需 API 密钥。',
    size: '7.3 MiB',
    initialPhase: 'missing',
  },
  {
    id: 'ppocr-downloading',
    name: 'PP-OCRv6 Small',
    capability: '截图识字 · OCR',
    description: '轻量中文识别模型，适合从截图提取题目。',
    size: '29.7 MiB',
    initialPhase: 'downloading',
    initialProgress: 42,
  },
  {
    id: 'sherpa-paused',
    name: 'Sherpa Zipformer',
    capability: '语音转文字 · STT',
    description: '离线转写语音，模型资源保存在本机。',
    size: '160.0 MiB',
    initialPhase: 'paused',
    initialProgress: 68,
  },
  {
    id: 'kokoro-failed',
    name: 'Kokoro',
    capability: '文本转语音 · TTS',
    description: '离线朗读复习题目，可在设置中选择音色。',
    size: '406.9 MiB',
    initialPhase: 'failed',
  },
  {
    id: 'tesseract-ready',
    name: 'Tesseract',
    capability: '截图识字 · OCR',
    description: '资源已部署，尚未设为当前识字模型。',
    size: '7.3 MiB',
    initialPhase: 'ready',
  },
  {
    id: 'ppocr-selected',
    name: 'PP-OCRv6 Small',
    capability: '截图识字 · OCR',
    description: '资源已部署，当前用于截图识字。',
    size: '29.7 MiB',
    initialPhase: 'selected',
  },
];

const PHASE_LABELS: Record<PreviewPhase, string> = {
  missing: '未部署',
  downloading: '下载中',
  paused: '已暂停',
  failed: '下载失败',
  ready: '已部署',
  selected: '已选择',
};

/** 中文：展示状态一致的按钮基类，视觉样式由当前状态选择变体。 */
function PreviewActionButton({
  action,
  label,
  modelName,
  variant,
  disabled = false,
  onClick,
}: {
  /** 中文：当前按钮在演示流程中的动作身份。 */
  action: PreviewAction | 'selected';
  /** 中文：按钮内展示的中文文案。 */
  label: string;
  /** 中文：用于读屏器区分同一页面中的多个模型操作。 */
  modelName: string;
  /** 中文：主题强调、次要或安静操作样式。 */
  variant: 'primary' | 'secondary' | 'quiet' | 'selection' | 'selected';
  /** 中文：已选卡片只展示状态，不允许重复选择。 */
  disabled?: boolean;
  /** 中文：只修改当前故事的演示状态，不执行真实下载。 */
  onClick?: () => void;
}) {
  const Icon =
    action === 'download'
      ? Download
      : action === 'pause'
        ? Pause
        : action === 'cancel'
          ? X
          : action === 'selected'
            ? Check
            : action === 'select'
              ? null
              : Play;

  return (
    <button
      type="button"
      className={`local-preview-action local-preview-action--${variant}`}
      aria-label={`${label} ${modelName}`}
      data-preview-action={action}
      data-selection-control={
        action === 'select' || action === 'selected' ? 'true' : undefined
      }
      disabled={disabled}
      onClick={onClick}
    >
      {Icon ? <Icon size={14} strokeWidth={2} aria-hidden="true" /> : null}
      <span>{label}</span>
    </button>
  );
}

/** 中文：按模型当前演示状态渲染说明、进度和一组共用按钮样式。 */
function LocalModelPreviewCard({
  model,
  state,
  onAction,
}: {
  /** 中文：卡片的只读模型信息。 */
  model: LocalModelPreviewCardData;
  /** 中文：卡片当前演示状态。 */
  state: LocalModelPreviewCardState;
  /** 中文：更新本地故事状态，不触发模型管理 API。 */
  onAction: (action: PreviewAction) => void;
}) {
  const { phase, progress } = state;
  const isInProgress = phase === 'downloading' || phase === 'paused';

  return (
    <article
      className={`local-preview-card local-preview-card--${phase}`}
      data-testid={`local-model-card-${model.id}`}
      data-state={phase}
    >
      <header className="local-preview-card__header">
        <div className="local-preview-card__identity">
          <h2>{model.name}</h2>
          <span className="local-preview-card__local-tag">本地</span>
        </div>
        {phase === 'ready' ? (
          <PreviewActionButton
            action="select"
            label="选择"
            modelName={model.name}
            variant="selection"
            onClick={() => onAction('select')}
          />
        ) : null}
        {phase === 'selected' ? (
          <PreviewActionButton
            action="selected"
            label="已选择"
            modelName={model.name}
            variant="selected"
            disabled
          />
        ) : null}
      </header>

      <p className="local-preview-card__capability">{model.capability}</p>
      <p className="local-preview-card__description">{model.description}</p>

      {!isInProgress && phase !== 'selected' ? (
        <div
          className={`local-preview-card__state local-preview-card__state--${phase}`}
          data-preview-state={phase}
        >
          <span className="local-preview-card__state-dot" aria-hidden="true" />
          <span className="local-preview-card__state-label">
            {PHASE_LABELS[phase]}
          </span>
          {phase === 'missing' ? (
            <span className="local-preview-card__state-detail">
              部署后即可选择
            </span>
          ) : null}
          {phase === 'failed' ? (
            <span className="local-preview-card__state-detail">可重试下载</span>
          ) : null}
        </div>
      ) : null}

      {isInProgress ? (
        <div className="local-preview-card__progress">
          <progress
            className="local-preview-card__progress-track"
            aria-label="下载进度"
            max={100}
            value={progress}
          />
          <div className="local-preview-card__progress-copy">
            <span>{phase === 'paused' ? '下载已暂停' : '正在下载资源'}</span>
            <span>{progress}%</span>
          </div>
        </div>
      ) : null}

      <footer className="local-preview-card__footer">
        <div className="local-preview-card__meta">
          <span>{model.size}</span>
        </div>
        <div className="local-preview-card__actions">
          {phase === 'missing' ? (
            <PreviewActionButton
              action="download"
              label="下载并部署"
              modelName={model.name}
              variant="primary"
              onClick={() => onAction('download')}
            />
          ) : null}
          {phase === 'downloading' ? (
            <>
              <PreviewActionButton
                action="pause"
                label="暂停"
                modelName={model.name}
                variant="secondary"
                onClick={() => onAction('pause')}
              />
              <PreviewActionButton
                action="cancel"
                label="取消"
                modelName={model.name}
                variant="quiet"
                onClick={() => onAction('cancel')}
              />
            </>
          ) : null}
          {phase === 'paused' ? (
            <>
              <PreviewActionButton
                action="download"
                label="继续下载"
                modelName={model.name}
                variant="primary"
                onClick={() => onAction('download')}
              />
              <PreviewActionButton
                action="cancel"
                label="取消"
                modelName={model.name}
                variant="quiet"
                onClick={() => onAction('cancel')}
              />
            </>
          ) : null}
          {phase === 'failed' ? (
            <PreviewActionButton
              action="download"
              label="重试"
              modelName={model.name}
              variant="primary"
              onClick={() => onAction('download')}
            />
          ) : null}
        </div>
      </footer>
    </article>
  );
}

/** 中文：本地模型卡片状态视觉稿；交互只切换故事状态，不执行真实操作。 */
export function LocalModelCardActionsPreview() {
  const [states, setStates] = useState<
    Record<string, LocalModelPreviewCardState>
  >(() =>
    Object.fromEntries(
      PREVIEW_CARDS.map(model => [
        model.id,
        {
          phase: model.initialPhase,
          progress: model.initialProgress ?? 0,
        },
      ])
    )
  );

  /** 中文：在当前卡片上模拟状态转换，避免故事预览接入真实资源管理器。 */
  function handleAction(modelId: string, action: PreviewAction) {
    setStates(current => {
      const previous = current[modelId];
      if (!previous) return current;

      const next: LocalModelPreviewCardState =
        action === 'download'
          ? {
              phase: 'downloading',
              progress: previous.phase === 'paused' ? previous.progress : 0,
            }
          : action === 'pause'
            ? { ...previous, phase: 'paused' }
            : action === 'cancel'
              ? { phase: 'missing', progress: 0 }
              : { ...previous, phase: 'selected' };

      return { ...current, [modelId]: next };
    });
  }

  return (
    <main className="local-model-card-preview">
      <header className="local-model-card-preview__heading">
        <div>
          <p className="local-model-card-preview__eyebrow">设置 · 本地模型</p>
          <h1>部署状态与卡片操作</h1>
          <p className="local-model-card-preview__intro">
            点击按钮可切换演示状态；不会开始真实下载，也不会修改已选模型。
          </p>
        </div>
        <span className="local-model-card-preview__legend">
          按钮层级在所有状态中保持一致
        </span>
      </header>

      <section
        className="local-model-card-preview__grid"
        aria-label="本地模型部署与选择状态"
      >
        {PREVIEW_CARDS.map(model => (
          <LocalModelPreviewCard
            key={model.id}
            model={model}
            state={states[model.id]}
            onAction={action => handleAction(model.id, action)}
          />
        ))}
      </section>
    </main>
  );
}
