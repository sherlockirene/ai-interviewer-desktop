// 中文：订阅当前配置的最近一次长期记忆检索状态。
import { useEffect, useState } from 'react';
import {
  getMemoryHealthKey,
  memoryHealthTracker,
} from 'renderer/application/runtime/factories/longTermMemoryHealth';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export function useMemoryRetrievalHealth(): 'unknown' | 'ok' | 'error' {
  const key = useSettingsStore(getMemoryHealthKey);
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(value => value + 1);
    const unsubscribe = memoryHealthTracker.subscribe(update);
    const timer = window.setInterval(update, 15000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);
  return memoryHealthTracker.get(key, Date.now());
}
