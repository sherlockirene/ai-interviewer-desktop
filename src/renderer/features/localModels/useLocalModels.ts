import i18n from 'i18n';
/** 中文：部署容器订阅共享客户端，UI不直接调用Provider或Preload。 */
import { useEffect, useSyncExternalStore } from 'react';
import { getLocalModelsRuntime } from 'renderer/application/runtime/bootstrap/localModelsRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { LocalModelAction, LocalModelId } from 'shared/localModels/types';
import { resolveDeletedLocalModelSelectionDomain } from './localModelSelectionCleanup';
/** 中文：错误进入现有通知中心，不在题目或设置页额外占据错误条。 */
export const notifyLocalModelFailure = (
  action: LocalModelAction = 'download'
) => {
  const center = getNotificationRuntime().center;
  const isDelete = action === 'delete';
  const item = center.notify({
    code: isDelete
      ? 'local_model_delete_failed'
      : 'local_model_download_failed',
    reason: 'deployment',
    level: 'warning',
    dedupeKey: `local-model-deployment-${action}`,
    message: i18n.t(
      isDelete
        ? 'settings:localModels.deleteError'
        : 'settings:localModels.error'
    ),
  });
  center.dismiss(item.id);
};
export const useLocalModels = () => {
  const runtime = getLocalModelsRuntime();
  const state = useSyncExternalStore(
    runtime.subscribe,
    runtime.getState,
    runtime.getState
  );
  useEffect(() => runtime.start(), [runtime]);
  useEffect(() => {
    void runtime.refresh().catch(() => undefined);
  }, [runtime]);
  const action = (id: LocalModelId, command: LocalModelAction) => {
    /** 中文：仅资源确认不可用时，清除绑定该模型的正式能力选择。 */
    const clearUnavailableSelection = () => {
      const snapshot = runtime
        .getState()
        .models.find(item => item.model.id === id);
      if (
        !snapshot ||
        snapshot.phase === 'ready' ||
        snapshot.phase === 'deleting'
      )
        return;

      const settings = useSettingsStore.getState();
      const domain = resolveDeletedLocalModelSelectionDomain({
        snapshot,
        selection:
          settings.capabilitySelectionByDomain[snapshot.model.capability],
        bindings: settings.capabilityBindingsById,
      });
      if (domain) settings.clearCapabilitySelection(domain);
    };

    void runtime
      .action(id, command)
      .then(() => {
        if (command === 'delete') clearUnavailableSelection();
      })
      .catch(() => {
        if (command === 'delete') clearUnavailableSelection();
        notifyLocalModelFailure(command);
      });
  };
  const dismiss = () => {
    void runtime.dismissPrompt().catch(notifyLocalModelFailure);
  };
  const confirm = async (
    /** 中文：已通过本地模型目录校验的用户选择。 */
    ids: readonly LocalModelId[]
  ) => {
    try {
      for (const id of ids) await runtime.action(id, 'download');
      await runtime.dismissPrompt();
    } catch (error) {
      notifyLocalModelFailure();
      throw error;
    }
  };
  return { state, action, dismiss, confirm };
};
