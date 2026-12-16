/** Replay 业务请求的新鲜度句柄；不负责 Provider transport 取消。 */
export type ReplayRequestFreshnessHandle = {
  /** 当前业务请求的稳定作用域，必须包含会话和目标对象。 */
  scopeKey: string;
  /** 同一作用域内递增的业务请求版本。 */
  version: number;
};

type ActiveReplayRequest = ReplayRequestFreshnessHandle & {
  /** 用户是否已经取消当前业务操作。 */
  cancelled: boolean;
};

/** 只管理 Replay 结果是否仍新鲜；真实 transport 取消由公共 AI 取消入口负责。 */
export class ReplayRequestFreshnessPolicy {
  private sequence = 0;
  private readonly active = new Map<string, ActiveReplayRequest>();

  public begin(
    /** 当前业务任务的稳定作用域；不同会话不会共享状态。 */
    scopeKey: string
  ): ReplayRequestFreshnessHandle {
    const request: ActiveReplayRequest = {
      scopeKey,
      version: ++this.sequence,
      cancelled: false,
    };
    this.active.set(scopeKey, request);
    return request;
  }

  public cancel(
    /** 取消指定业务作用域，并返回供公共 transport 入口使用的作用域。 */
    scopeKey: string
  ): string | undefined {
    const request = this.active.get(scopeKey);
    if (!request) return undefined;
    request.cancelled = true;
    return request.scopeKey;
  }

  public cancelByScope(
    /** 取消所有匹配同一 transport 作用域的业务请求。 */
    scopeKey: string
  ): void {
    for (const request of this.active.values()) {
      if (request.scopeKey === scopeKey) request.cancelled = true;
    }
  }

  public isCurrent(
    /** 待判断的业务请求句柄。 */
    handle: ReplayRequestFreshnessHandle
  ): boolean {
    const current = this.active.get(handle.scopeKey);
    return current?.version === handle.version && !current.cancelled;
  }

  public wasCancelled(
    /** 待判断的业务请求句柄。 */
    handle: ReplayRequestFreshnessHandle
  ): boolean {
    const current = this.active.get(handle.scopeKey);
    return current?.version === handle.version && current.cancelled;
  }

  public finish(
    /** 结束一个业务请求；不会影响同一作用域已经替代它的新请求。 */
    handle: ReplayRequestFreshnessHandle
  ): void {
    const current = this.active.get(handle.scopeKey);
    if (current?.version === handle.version) {
      this.active.delete(handle.scopeKey);
    }
  }
}
