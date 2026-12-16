/** 中文：首次提醒和状态栏共用资源客户端，任务不随路由销毁。 */
import i18n from 'i18n';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/ocrNotifications';
import { LocalModelsPresentationContext } from './LocalModelsPresentationContext';
import { LocalModelsPrompt } from './LocalModelsPrompt';
import { notifyLocalModelFailure, useLocalModels } from './useLocalModels';
import { useOcrAvailability } from './useOcrAvailability';

const FIRST_RUN_NOTICE_DEDUPE_KEY = 'local-models-first-run';

export interface LocalModelsShellProps {
  /** 中文：正式路由内容始终挂载，首启通知不阻断首页。 */
  children: ReactNode;
}
export function LocalModelsShell({ children }: LocalModelsShellProps) {
  const { state, action, dismiss, confirm } = useLocalModels();
  const ocrAvailability = useOcrAvailability();
  const [isPromptOpen, setPromptOpen] = useState(false);
  const failures = useRef(new Set<string>());
  const notificationCenter = getNotificationRuntime().center;
  useEffect(() => {
    if (ocrAvailability === 'unavailable') notificationCenter.notify(OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION);
    else if (ocrAvailability === 'available' && OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION.dedupeKey)
      notificationCenter.dismissByDedupeKey(OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION.dedupeKey);
  }, [ocrAvailability, notificationCenter]);
  useEffect(() => {
    for (const item of state.models) {
      const key = item.model.id;
      if (item.phase === 'failed' && !failures.current.has(key)) {
        failures.current.add(key);
        notifyLocalModelFailure();
      } else if (item.phase !== 'failed') failures.current.delete(key);
    }
  }, [state]);
  const missing = state.models
    .filter(
      item =>
        item.runtimeReady !== false &&
        (item.phase === 'missing' || item.phase === 'failed')
    )
    .map(item => item.model);
  const shouldShowFirstRunNotice = !state.prompted && missing.length > 0;

  useEffect(() => {
    if (shouldShowFirstRunNotice) {
      notificationCenter.notify({
        level: 'info',
        code: 'local_models_first_run',
        dedupeKey: FIRST_RUN_NOTICE_DEDUPE_KEY,
        message: i18n.t('notification:localModels.firstRun'),
        messageTranslation: { key: 'localModels.firstRun' },
        action: {
          id: 'open_local_models',
          label: i18n.t('notification:actions.openLocalModels'),
          labelTranslation: { key: 'actions.openLocalModels' },
        },
      });
    } else if (state.prompted || state.models.length > 0) {
      notificationCenter.dismissByDedupeKey(FIRST_RUN_NOTICE_DEDUPE_KEY);
    }
  }, [
    notificationCenter,
    shouldShowFirstRunNotice,
    state.models.length,
    state.prompted,
  ]);

  // 中文：已有全部本地资源时也记录已处理，避免将来无关升级突然弹推荐。
  useEffect(() => {
    if (!state.prompted && state.models.length > 0 && missing.length === 0)
      dismiss();
  }, [state.prompted, state.models.length, missing.length]);

  const closePrompt = () => {
    setPromptOpen(false);
    notificationCenter.dismissByDedupeKey(FIRST_RUN_NOTICE_DEDUPE_KEY);
  };

  return (
    <LocalModelsPresentationContext.Provider
      value={{
        models: state.models,
        onAction: action,
        onOpenPrompt: () => {
          if (missing.length === 0) return;
          notificationCenter.dismissByDedupeKey(FIRST_RUN_NOTICE_DEDUPE_KEY);
          setPromptOpen(true);
        },
      }}
    >
      {children}
      {isPromptOpen && missing.length > 0 ? (
        <LocalModelsPrompt
          models={missing}
          onSkip={() => {
            closePrompt();
            dismiss();
          }}
          onConfirm={ids => {
            void confirm(ids)
              .then(closePrompt)
              .catch(() => undefined);
          }}
        />
      ) : null}
    </LocalModelsPresentationContext.Provider>
  );
}
