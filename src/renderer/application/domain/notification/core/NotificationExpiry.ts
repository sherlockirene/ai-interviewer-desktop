// 中文：仅管理可见阅读时间；到期回调由通知中心负责收起消息。
/** 中文：一个提示的剩余时长与独立交互暂停原因。 */
interface ExpiryRecord {
  /** 中文：暂停时保存的剩余毫秒数。 */
  remaining: number;
  /** 中文：当前计时开始时间，空值表示未计时。 */
  startedAt: number | null;
  /** 中文：原生计时句柄。 */
  timer?: ReturnType<typeof setTimeout>;
  /** 中文：悬停和焦点分别记录，任一存在都不计时。 */
  pauses: Set<string>;
}

/** 中文：内部计时器，不存消息正文，不向 UI 公开第二套通知状态。 */
export class NotificationExpiry {
  private records = new Map<string, ExpiryRecord>();
  private visible = new Set<string>();
  private foreground = true;

  constructor(
    /** 中文：到期后通知中心收起提示的回调。 */ private readonly expire: (
      id: string
    ) => void
  ) {}

  public reset(
    /** 中文：提示标识。 */ id: string,
    /** 中文：允许的可见时长，空值为常驻。 */ ttl: number | null
  ): void {
    const pauses = this.records.get(id)?.pauses ?? new Set<string>();
    this.remove(id);
    if (ttl === null) return;
    this.records.set(id, {
      remaining: Math.max(0, ttl),
      startedAt: null,
      pauses,
    });
    this.sync(id);
  }

  public setVisible(
    /** 中文：当前实际渲染的提示标识。 */ ids: readonly string[]
  ): void {
    this.visible = new Set(ids);
    for (const [id, record] of this.records) {
      // 中文：提示卸载后不存在旧悬停或焦点，重新展示不得被残留交互永久暂停。
      if (!this.visible.has(id)) record.pauses.clear();
      this.sync(id);
    }
  }

  public setForeground(
    /** 中文：窗口是否在前台。 */ foreground: boolean
  ): void {
    this.foreground = foreground;
    for (const id of this.records.keys()) this.sync(id);
  }

  public interaction(
    /** 中文：提示标识。 */ id: string,
    /** 中文：独立交互原因。 */ reason: string,
    /** 中文：是否暂停该原因。 */ paused: boolean
  ): void {
    const record = this.records.get(id);
    if (!record) return;
    if (paused) record.pauses.add(reason);
    else record.pauses.delete(reason);
    this.sync(id);
  }

  public remove(/** 中文：需要取消计时的提示。 */ id: string): void {
    const record = this.records.get(id);
    if (record?.timer !== undefined) clearTimeout(record.timer);
    this.records.delete(id);
  }

  public clear(): void {
    for (const id of this.records.keys()) this.remove(id);
    this.visible.clear();
  }

  private sync(/** 中文：重新核对展示条件的提示。 */ id: string): void {
    const record = this.records.get(id);
    if (!record) return;
    const running =
      this.foreground && this.visible.has(id) && record.pauses.size === 0;
    if (!running && record.startedAt !== null) {
      clearTimeout(record.timer);
      record.remaining = Math.max(
        0,
        record.remaining - (Date.now() - record.startedAt)
      );
      record.startedAt = null;
      record.timer = undefined;
    } else if (running && record.startedAt === null) {
      record.startedAt = Date.now();
      record.timer = setTimeout(() => this.expire(id), record.remaining);
    }
  }
}
