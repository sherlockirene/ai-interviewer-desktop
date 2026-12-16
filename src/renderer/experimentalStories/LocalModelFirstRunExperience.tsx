// 中文：本地模型首启引导实验的交互入口，独立于正式 renderer。
import { Download } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import type { NotificationState } from 'renderer/application/domain/notification/types/notificationTypes';
import { NotificationHost } from 'renderer/shared/ui';
import { LocalModelFirstRunSelectionDialog } from './LocalModelFirstRunSelectionDialog';
import type {
  CapabilityId,
  LocalModelFirstRunStage,
  OcrModelId,
} from './localModelFirstRunCatalog';
import {
  LOCAL_MODEL_FIRST_RUN_COPY as COPY,
  formatLocalModelSizeMiB,
} from './localModelFirstRunCatalog';

export type { LocalModelFirstRunStage } from './localModelFirstRunCatalog';

export interface LocalModelFirstRunExperienceSlots {
  /** 中文：复用应用消息通知中心呈现的首启提示。 */
  notification: ReactNode;
  /** 中文：放在长期记忆状态后的紧凑下载进度。 */
  statusIndicator: ReactNode;
}

/** 中文：主界面通过槽位接收首启提示和状态栏下载进度。 */
export interface LocalModelFirstRunExperienceProps {
  /** 中文：让 Storybook 可直接进入首启、选择或下载状态。 */
  initialStage?: LocalModelFirstRunStage;
  /** 中文：主界面保持挂载，并接收通知中心和下载状态插槽。 */
  children: (slots: LocalModelFirstRunExperienceSlots) => ReactNode;
}

const ACTIVE_DOWNLOAD_PERCENT = 36;

/** 中文：状态栏进度仅占用短条，详细信息和控制在悬停内容中。 */
function LocalModelProgress({
  stage,
  onTogglePause,
  onCancel,
}: {
  /** 中文：下载可继续或暂停。 */
  stage: 'downloading' | 'paused';
  /** 中文：切换暂停和继续状态。 */
  onTogglePause: () => void;
  /** 中文：取消当前实验下载。 */
  onCancel: () => void;
}) {
  return (
    <div
      className="group relative inline-flex items-center"
      data-testid="local-model-progress"
    >
      <button
        type="button"
        aria-label={COPY.localProgress}
        className="inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-xs text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)] hover:text-[var(--ui-text-primary)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--ui-action)]"
      >
        <Download size={12} aria-hidden="true" />
        <span>{COPY.localProgress}</span>
        <progress
          className="h-1 w-12 accent-[var(--ui-action)]"
          max={100}
          value={stage === 'paused' ? 0 : ACTIVE_DOWNLOAD_PERCENT}
        />
      </button>
      <div
        className="invisible absolute bottom-full right-0 z-30 mb-2 w-64 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-3 text-left opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
        role="tooltip"
      >
        <strong className="text-xs text-[var(--ui-text-primary)]">
          {stage === 'paused' ? COPY.paused : COPY.downloading}
        </strong>
        <div className="mt-1 text-xs text-[var(--ui-text-secondary)]">
          {formatLocalModelSizeMiB(10.7)} / {formatLocalModelSizeMiB(29.7)}
        </div>
        <div className="mt-2 flex justify-end gap-2">
          <button
            type="button"
            className="rounded border border-[var(--ui-border)] px-2 py-1 text-xs text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)]"
            onClick={onTogglePause}
          >
            {stage === 'paused' ? COPY.resume : COPY.pause}
          </button>
          <button
            type="button"
            className="rounded border border-[var(--ui-border)] px-2 py-1 text-xs text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)]"
            onClick={onCancel}
          >
            {COPY.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function LocalModelFirstRunExperience({
  children,
  initialStage = 'hint',
}: LocalModelFirstRunExperienceProps) {
  const [stage, setStage] = useState(initialStage);
  const [selected, setSelected] = useState<CapabilityId[]>(() =>
    initialStage === 'downloading' || initialStage === 'paused'
      ? ['ocr', 'stt']
      : []
  );
  const [ocrModel, setOcrModel] = useState<OcrModelId>('ppocr');
  const [notificationCenter] = useState(() => new NotificationCenter());
  const [notificationState, setNotificationState] = useState<NotificationState>(
    () => notificationCenter.getState()
  );

  useEffect(() => {
    const unsubscribe = notificationCenter.subscribe(setNotificationState);
    if (initialStage === 'hint') {
      notificationCenter.notify({
        level: 'info',
        code: 'local_model_first_run',
        dedupeKey: 'local-model-first-run',
        message: COPY.firstRunNotification,
        // 中文：视觉稿复用既有通知动作外观，点击后在 Story 内打开用途选择浮层。
        action: { id: 'open_settings', label: COPY.choose },
      });
    }
    return () => {
      unsubscribe();
      notificationCenter.dispose();
    };
  }, [initialStage, notificationCenter]);

  const notification =
    stage === 'hint' ? (
      <NotificationHost
        messages={notificationState.messages}
        isInterviewBusy={false}
        onDismiss={id => {
          notificationCenter.dismiss(id);
          setStage('dismissed');
        }}
        onAction={({ messageId }) => {
          notificationCenter.dismiss(messageId);
          setStage('selection');
        }}
        onPauseAutoDismiss={(id, reason) =>
          notificationCenter.pauseAutoDismiss(id, reason)
        }
        onResumeAutoDismiss={(id, reason) =>
          notificationCenter.resumeAutoDismiss(id, reason)
        }
        onVisibleMessagesChange={ids =>
          notificationCenter.setVisibleMessages(ids)
        }
      />
    ) : null;

  const statusIndicator =
    stage === 'downloading' || stage === 'paused' ? (
      <LocalModelProgress
        stage={stage}
        onTogglePause={() =>
          setStage(current => (current === 'paused' ? 'downloading' : 'paused'))
        }
        onCancel={() => setStage('dismissed')}
      />
    ) : null;

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      {children({ notification, statusIndicator })}
      {stage === 'selection' ? (
        <LocalModelFirstRunSelectionDialog
          selected={selected}
          ocrModel={ocrModel}
          onToggleCapability={(id, checked) =>
            setSelected(current =>
              checked ? [...current, id] : current.filter(item => item !== id)
            )
          }
          onOcrModelChange={setOcrModel}
          onLater={() => setStage('dismissed')}
          onDownload={() => setStage('downloading')}
        />
      ) : null}
    </div>
  );
}
