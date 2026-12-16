// 中文：主页和设置页复用长期记忆健康检查，停用或卸载后忽略迟到结果。
import { useEffect, useState } from 'react';
import { resolveQdrantUrl } from 'renderer/application/runtime/factories/createVectorStore';
import type { QdrantHealthStatus } from './mainScreenState.selectors';

/** 中文：按开关决定是否轮询知识库服务，返回当前健康状态。 */
export function useQdrantHealth(
  /** 中文：长期记忆是否开启。 */ enabled: boolean
): QdrantHealthStatus {
  const [health, setHealth] = useState<QdrantHealthStatus>('unknown');
  useEffect(() => {
    if (!enabled) {
      setHealth('unknown');
      return;
    }
    let active = true;
    const check = async () => {
      try {
        const response = await fetch(new URL('/healthz', resolveQdrantUrl()));
        if (active) setHealth(response.ok ? 'ok' : 'error');
      } catch {
        if (active) setHealth('error');
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [enabled]);
  return health;
}
