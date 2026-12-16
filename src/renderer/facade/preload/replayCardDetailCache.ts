// 完整详情只在读取边界保留五张卡片，不缓存会话或轻量列表。
import type { ReplayCardDetail } from 'shared/interview-replay/types';

const caches = new WeakMap<object, ReplayCardDetailCache>();
const keyFor = (sessionId: string, cardId: string) =>
  JSON.stringify([sessionId, cardId]);

class ReplayCardDetailCache {
  private readonly entries = new Map<string, ReplayCardDetail>();
  private revision = 0;
  private pendingWrites = 0;

  public get(sessionId: string, cardId: string) {
    const key = keyFor(sessionId, cardId);
    const detail = this.entries.get(key);
    if (detail) {
      this.entries.delete(key);
      this.entries.set(key, detail);
    }
    return detail;
  }

  public async read(
    sessionId: string,
    cardId: string,
    load: () => Promise<ReplayCardDetail | null>,
    signal?: AbortSignal
  ) {
    if (signal?.aborted) return null;
    const cached = this.get(sessionId, cardId);
    if (cached) return cached;
    const revision = this.revision;
    const detail = await load();
    if (signal?.aborted) return null;
    if (detail && revision === this.revision && this.pendingWrites === 0) {
      this.entries.set(keyFor(sessionId, cardId), detail);
      while (this.entries.size > 5) {
        const oldest = this.entries.keys().next().value;
        if (oldest === undefined) break;
        this.entries.delete(oldest);
      }
    }
    return detail;
  }

  public async mutate<T>(
    sessionId: string,
    cardId: string | undefined,
    write: () => Promise<T>
  ): Promise<T> {
    const invalidate = () => {
      this.revision++;
      for (const [key, detail] of this.entries) {
        if (
          detail.interviewId === sessionId &&
          (cardId === undefined || detail.cardId === cardId)
        ) {
          this.entries.delete(key);
        }
      }
    };
    invalidate();
    this.pendingWrites++;
    try {
      return await write();
    } finally {
      this.pendingWrites--;
      invalidate();
    }
  }
}

// 主页面和回放的 facade 共用失效规则，避免各自再保存五张详情。
export const getReplayCardDetailCache = (api: object) => {
  let cache = caches.get(api);
  if (!cache) {
    cache = new ReplayCardDetailCache();
    caches.set(api, cache);
  }
  return cache;
};
