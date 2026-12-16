/** 中文：把本地模型任务压缩进状态栏；详情仅在悬停或聚焦时展开。 */
import { Download, Pause, Play, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  LocalModelAction,
  LocalModelId,
  LocalModelPhase,
  LocalModelSnapshot,
} from 'shared/localModels/types';
import { LocalModelActionButton } from './LocalModelActionButton';
import { modelSizeLabel } from './LocalModelControls';
import './localModelDownloadBar.css';

const ACTIVE_PHASES = new Set<LocalModelPhase>([
  'queued',
  'downloading',
  'paused',
  'verifying',
]);

/** 中文：由受信模型总大小计算可展示的百分比，避免越界和除零。 */
const getProgressPercent = (snapshot: LocalModelSnapshot) => {
  if (snapshot.model.sizeBytes <= 0) return 0;
  return Math.min(
    100,
    Math.max(
      0,
      Math.round((snapshot.downloadedBytes / snapshot.model.sizeBytes) * 100)
    )
  );
};

export interface LocalModelDownloadBarProps {
  /** 中文：与设置卡片共用的任务快照列表。 */
  models: readonly LocalModelSnapshot[];
  /** 中文：暂停、继续或取消动作复用共享资源客户端。 */
  onAction: (id: LocalModelId, action: LocalModelAction) => void;
}

export function LocalModelDownloadBar({
  models,
  onAction,
}: LocalModelDownloadBarProps) {
  const { t } = useTranslation('settings');
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPinnedOpen, setIsPinnedOpen] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const active = models.filter(item => ACTIVE_PHASES.has(item.phase));
  if (!active.length) return null;
  const primary =
    active.find(item => item.phase === 'downloading') ?? active[0];
  const primaryPercent = getProgressPercent(primary);
  const statusIndicatorLabel = t('localModels.statusIndicator', {
    count: active.length,
    name: primary.model.name,
    percent: primaryPercent,
  });
  const showDetails =
    isPinnedOpen || (!isDismissed && (isHovered || isFocused));

  return (
    <fieldset
      className="local-model-download-status"
      data-testid="local-model-download-indicator"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsFocused(false);
          setIsPinnedOpen(false);
          setIsDismissed(false);
        }
      }}
      onFocus={() => setIsFocused(true)}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          setIsPinnedOpen(false);
          setIsDismissed(true);
        }
      }}
      onMouseEnter={() => {
        setIsHovered(true);
        setIsDismissed(false);
      }}
      onMouseLeave={() => setIsHovered(false)}
    >
      <legend className="sr-only">{statusIndicatorLabel}</legend>
      <button
        type="button"
        aria-expanded={showDetails}
        aria-label={statusIndicatorLabel}
        className="local-model-download-trigger"
        onClick={() => {
          const nextOpen = !isPinnedOpen;
          setIsPinnedOpen(nextOpen);
          setIsDismissed(!nextOpen);
        }}
      >
        <span className="local-model-download-icon" aria-hidden="true">
          <Download size={12} strokeWidth={1.8} />
        </span>
        <span
          className="local-model-download-mini-progress"
          data-testid="local-model-download-mini-progress"
          aria-hidden="true"
        >
          <span style={{ width: `${primaryPercent}%` }} />
        </span>
        <span className="local-model-download-percent" aria-hidden="true">
          {primaryPercent}%
        </span>
      </button>

      {showDetails ? (
        <section
          aria-label={t('localModels.tasks')}
          className="local-model-download-popover"
          data-testid="local-model-download-details"
        >
          <div className="local-model-download-popover-heading">
            <span>{t('localModels.tasks')}</span>
            {active.length > 1 ? <span>{active.length}</span> : null}
          </div>
          <div className="local-model-download-task-list">
            {active.map(snapshot => {
              const percent = getProgressPercent(snapshot);
              const { model, phase, downloadedBytes } = snapshot;
              const isBusy = ACTIVE_PHASES.has(phase);

              return (
                <article
                  key={model.id}
                  className="local-model-download-task"
                  data-local-model-id={model.id}
                  data-model-phase={phase}
                >
                  <div className="local-model-download-task-heading">
                    <strong className="select-text">{model.name}</strong>
                    <span>{t(`localModels.phases.${phase}`)}</span>
                  </div>
                  <progress
                    aria-label={t('localModels.progressLabel', {
                      name: model.name,
                    })}
                    className="local-model-download-detail-progress"
                    max={100}
                    value={percent}
                  />
                  <div className="local-model-download-task-size">
                    <span className="select-text">
                      {t('localModels.sizeProgress', {
                        downloaded: modelSizeLabel(downloadedBytes),
                        total: modelSizeLabel(model.sizeBytes),
                      })}
                    </span>
                    <span>{percent}%</span>
                  </div>
                  <div className="local-model-download-task-actions">
                    {phase === 'paused' ? (
                      <LocalModelActionButton
                        action="resume"
                        ariaLabel={t('localModels.resumeModel', {
                          name: model.name,
                        })}
                        label={t('localModels.resume')}
                        variant="primary"
                        size="compact"
                        icon={<Play size={12} />}
                        onClick={() => onAction(model.id, 'download')}
                      />
                    ) : null}
                    {['queued', 'downloading'].includes(phase) ? (
                      <LocalModelActionButton
                        action="pause"
                        ariaLabel={t('localModels.pauseModel', {
                          name: model.name,
                        })}
                        label={t('localModels.pause')}
                        variant="secondary"
                        size="compact"
                        icon={<Pause size={12} />}
                        onClick={() => onAction(model.id, 'pause')}
                      />
                    ) : null}
                    {isBusy ? (
                      <LocalModelActionButton
                        action="cancel"
                        ariaLabel={t('localModels.cancelModel', {
                          name: model.name,
                        })}
                        label={t('localModels.cancel')}
                        variant="quiet"
                        size="compact"
                        icon={<X size={12} />}
                        onClick={() => onAction(model.id, 'cancel')}
                      />
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </fieldset>
  );
}
