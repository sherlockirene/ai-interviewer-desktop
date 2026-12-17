// 中文：把更新设置卡片连接到主进程 updater 与 preload 状态桥。
import { useCallback, useEffect, useState } from 'react';
import { useAppUpdateState } from 'renderer/features/interview/hooks/useAppUpdateState';
import type { UpdateSource, UpdateState } from 'shared/update/types';
import { version as appVersion } from '~/package.json';
import type { SoftwareUpdatePresentationStatus } from './SettingsSoftwareUpdateSection';
import { SettingsSoftwareUpdateSection } from './SettingsSoftwareUpdateSection';

const isUpdateSource = (value: unknown): value is UpdateSource =>
  value === 'github' || value === 'oss';

const resolvePresentationStatus = (
  state: UpdateState
): SoftwareUpdatePresentationStatus => {
  switch (state.status) {
    case 'error':
      return 'failed';
    case 'idle':
    case 'checking':
    case 'upToDate':
    case 'available':
    case 'downloading':
    case 'downloaded':
      return state.status;
  }
};

export function SettingsSoftwareUpdateSectionContainer() {
  const updateState = useAppUpdateState();
  const [selectedSource, setSelectedSource] = useState<UpdateSource>('github');

  useEffect(() => {
    let active = true;
    const updateApi =
      typeof window === 'undefined' ? undefined : window.App?.update;
    if (!updateApi) return;

    void updateApi
      .getSource()
      .then(source => {
        if (active && isUpdateSource(source)) setSelectedSource(source);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const handleCheckForUpdates = useCallback(() => {
    const updateApi =
      typeof window === 'undefined' ? undefined : window.App?.update;
    if (!updateApi) return;
    void updateApi
      .setSource(selectedSource)
      .then(() => updateApi.checkForUpdates())
      .catch(() => undefined);
  }, [selectedSource]);

  const handleSourceChange = useCallback(
    (source: UpdateSource) => {
      setSelectedSource(source);
      const updateApi =
        typeof window === 'undefined' ? undefined : window.App?.update;
      if (!updateApi) return;

      void updateApi
        .setSource(source)
        .then(() => {
          if (
            updateState.status === 'available' ||
            updateState.status === 'error'
          ) {
            return updateApi.checkForUpdates();
          }
        })
        .catch(() => undefined);
    },
    [updateState.status]
  );

  const handleUpdateAction = useCallback(() => {
    const updateApi =
      typeof window === 'undefined' ? undefined : window.App?.update;
    void updateApi?.installUpdate().catch(() => undefined);
  }, []);

  return (
    <SettingsSoftwareUpdateSection
      version={updateState.currentVersion ?? appVersion}
      status={resolvePresentationStatus(updateState)}
      updateVersion={'version' in updateState ? updateState.version : undefined}
      downloadPercent={
        updateState.status === 'downloading' ? updateState.percent : 0
      }
      selectedSource={selectedSource}
      onSourceChange={handleSourceChange}
      onCheckForUpdates={handleCheckForUpdates}
      onUpdateAction={handleUpdateAction}
    />
  );
}
