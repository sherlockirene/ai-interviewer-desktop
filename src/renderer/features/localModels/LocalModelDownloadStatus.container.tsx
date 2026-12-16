/** 中文：把应用壳提供的下载快照装配为状态栏内联指示。 */
import { useContext } from 'react';
import { LocalModelDownloadBar } from './LocalModelDownloadBar';
import { LocalModelsPresentationContext } from './LocalModelsPresentationContext';

export function LocalModelDownloadStatus() {
  const localModels = useContext(LocalModelsPresentationContext);
  if (!localModels) return null;

  return (
    <LocalModelDownloadBar
      models={localModels.models}
      onAction={localModels.onAction}
    />
  );
}
