/** 中文：按请求来源限制问答并发，并为允许排队的自动问题保序等待。 */
export type AiRequestConcurrencyLease = {
  /** 中文：本次请求已占用名额，可在结束时释放。 */
  release: () => void;
  /** 中文：本次请求是否曾等待并发名额。 */
  queued: boolean;
};

/** 中文：等待使用名额的请求；上限随请求配置冻结。 */
type WaitingRequest = {
  /** 中文：该请求准入时允许的同来源最大并发数。 */
  maxConcurrent: number;
  /** 中文：获得名额后唤醒请求执行。 */
  resolve: (lease: AiRequestConcurrencyLease | null) => void;
};

/** 中文：管理不同请求来源的并发名额与先进先出等待队列。 */
export class AiRequestConcurrencyGate {
  private readonly activeByScope = new Map<string, number>();
  private readonly waitingByScope = new Map<string, WaitingRequest[]>();

  /** 中文：读取该来源当前已占用的名额数，仅用于拒绝日志。 */
  public getActiveCount(
    /** 中文：需要查询的问答来源。 */
    scope: string
  ): number {
    return this.activeByScope.get(scope) ?? 0;
  }

  /** 中文：请求有空位时立即获取名额；无空位时返回 null。 */
  public tryAcquire(
    /** 中文：互不争抢名额的问答来源。 */
    scope: string,
    /** 中文：该来源允许的最大并行请求数。 */
    maxConcurrent: number
  ): AiRequestConcurrencyLease | null {
    const active = this.activeByScope.get(scope) ?? 0;
    if (active >= maxConcurrent) return null;
    this.activeByScope.set(scope, active + 1);
    return { release: this.createRelease(scope), queued: false };
  }

  /** 中文：请求有空位时立即获取，否则按来源加入 FIFO 队列。 */
  public acquire(
    scope: string,
    maxConcurrent: number
  ): Promise<AiRequestConcurrencyLease>;
  public acquire(
    scope: string,
    maxConcurrent: number,
    signal: AbortSignal
  ): Promise<AiRequestConcurrencyLease | null>;
  public acquire(
    /** 中文：互不争抢名额的问答来源。 */
    scope: string,
    /** 中文：该来源允许的最大并行请求数。 */
    maxConcurrent: number,
    /** 中文：用户撤销目标时取消尚未获得名额的请求。 */
    signal?: AbortSignal
  ): Promise<AiRequestConcurrencyLease | null> {
    if (signal?.aborted) return Promise.resolve(null);
    const current = this.tryAcquire(scope, maxConcurrent);
    if (current) return Promise.resolve(current);
    return new Promise(resolve => {
      const waiting = this.waitingByScope.get(scope) ?? [];
      const cancel = () => {
        const index = waiting.indexOf(request);
        if (index < 0) return;
        waiting.splice(index, 1);
        if (waiting.length === 0) this.waitingByScope.delete(scope);
        request.resolve(null);
      };
      const request: WaitingRequest = {
        maxConcurrent,
        resolve: lease => {
          signal?.removeEventListener('abort', cancel);
          resolve(lease);
        },
      };
      waiting.push(request);
      this.waitingByScope.set(scope, waiting);
      signal?.addEventListener('abort', cancel, { once: true });
    });
  }

  /** 中文：测试清理入口；调用前必须确保没有仍等待中的请求。 */
  public resetForTest(): void {
    this.activeByScope.clear();
    this.waitingByScope.clear();
  }

  /** 中文：构造幂等释放函数，并在释放时交接名额给队首。 */
  private createRelease(
    /** 中文：需要释放名额的问答来源。 */
    scope: string
  ): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      let active = Math.max(0, (this.activeByScope.get(scope) ?? 0) - 1);
      const waiting = this.waitingByScope.get(scope) ?? [];
      while (waiting.length > 0) {
        const next = waiting[0];
        if (active >= next.maxConcurrent) break;
        waiting.shift();
        active += 1;
        next.resolve({
          release: this.createRelease(scope),
          queued: true,
        });
      }
      if (waiting.length > 0) {
        this.waitingByScope.set(scope, waiting);
      } else {
        this.waitingByScope.delete(scope);
      }
      if (active > 0) {
        this.activeByScope.set(scope, active);
      } else {
        this.activeByScope.delete(scope);
      }
    };
  }
}

/** 中文：所有问答应用服务共用名额，避免实例之间突破并发上限。 */
export const aiRequestConcurrencyGate = new AiRequestConcurrencyGate();
