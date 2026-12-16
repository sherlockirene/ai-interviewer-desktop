/** 中文：纯部署控件；设置和底部任务共用快照及动作回调。 */
import { Download, Pause, Play, RefreshCw, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  LocalModelAction,
  LocalModelId,
  LocalModelSnapshot,
} from 'shared/localModels/types';
import { LocalModelActionButton } from './LocalModelActionButton';
import {
  getLocalModelControlActions,
  modelSizeLabel,
} from './localModelControlActions';
export { modelSizeLabel } from './localModelControlActions';
import './localModelControls.css';

export interface LocalModelControlsProps {
  /** 中文：主进程派生的安全部署快照。 */
  snapshot: LocalModelSnapshot;
  /** 中文：只提交模型身份和动作，不写能力选择或发起模型推理。 */
  onAction: (id: LocalModelId, action: LocalModelAction) => void;
}

/** 中文：渲染卡片内容区的部署状态、进度和一致的下载操作。 */
export function LocalModelControls({
  snapshot,
  onAction,
}: LocalModelControlsProps) {
  const { t } = useTranslation('settings');
  const { model, phase, downloadedBytes } = snapshot;
  const busy = ['queued', 'downloading', 'paused', 'verifying'].includes(phase);
  const progressPercent =
    model.sizeBytes > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((downloadedBytes / model.sizeBytes) * 100))
        )
      : 0;
  const actions = getLocalModelControlActions(phase);

  return (
    <div
      className="local-model-controls"
      data-local-model-id={model.id}
      data-model-phase={phase}
    >
      {busy ? (
        <div data-local-model-progress>
          <progress
            aria-label={t('localModels.progressLabel', { name: model.name })}
            className="local-model-controls__progress-track"
            data-testid="local-model-progress"
            data-state={phase}
            max={model.sizeBytes}
            value={downloadedBytes}
          />
          <div className="local-model-controls__progress-copy">
            <span>{t(`localModels.phases.${phase}`)}</span>
            <span>
              {t('localModels.sizeProgress', {
                downloaded: modelSizeLabel(downloadedBytes),
                total: modelSizeLabel(model.sizeBytes),
              })}{' '}
              · {progressPercent}%
            </span>
          </div>
        </div>
      ) : (
        <div
          className="local-model-controls__state"
          data-local-model-state
          data-state={phase}
        >
          <span
            className="local-model-controls__state-dot"
            aria-hidden="true"
          />
          <span className="local-model-controls__state-label">
            {t(`localModels.phases.${phase}`)}
          </span>
          {phase === 'missing' ? (
            <span className="local-model-controls__state-detail">
              {t('localModels.deployHint')}
            </span>
          ) : null}
          {phase === 'failed' ? (
            <span className="local-model-controls__state-detail">
              {t('localModels.retryHint')}
            </span>
          ) : null}
          {snapshot.runtimeReady === false ? (
            <span className="local-model-controls__state-detail">
              {t('localModels.runtimeUnavailable')}
            </span>
          ) : null}
        </div>
      )}

      <div className="local-model-controls__footer">
        <span className="local-model-controls__size select-text">
          {modelSizeLabel(model.sizeBytes)}
        </span>
        <div className="local-model-controls__actions">
          {actions.map(({ action, modelAction, variant }) => {
            const label = t(`localModels.${action}`);
            const Icon =
              action === 'pause'
                ? Pause
                : action === 'resume'
                  ? Play
                  : action === 'cancel'
                    ? X
                    : action === 'retry'
                      ? RefreshCw
                      : action === 'delete'
                        ? Trash2
                        : Download;
            return (
              <LocalModelActionButton
                key={action}
                action={action}
                label={label}
                ariaLabel={t(`localModels.${action}Model`, {
                  name: model.name,
                })}
                variant={variant}
                size="regular"
                icon={<Icon size={13} strokeWidth={1.9} />}
                disabled={
                  modelAction === 'download' && snapshot.runtimeReady === false
                }
                onClick={() => onAction(model.id, modelAction)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
