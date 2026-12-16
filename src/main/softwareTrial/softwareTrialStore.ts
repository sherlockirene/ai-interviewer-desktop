import type { SoftwareTrialStatus } from 'shared/softwareTrial';

/** 中文：软件未登录试用的固定时长；每个应用版本分别计算。 */
export const SOFTWARE_TRIAL_DURATION_MS = 90 * 24 * 60 * 60 * 1000;

/** 中文：本机保存的单版本试用起点、到期点和最后观察时间。 */
type VersionTrialRecord = {
  /** 中文：本版本首次启动试用的 Unix 毫秒时间戳。 */
  startedAt: number;
  /** 中文：固定试用窗口的到期 Unix 毫秒时间戳。 */
  expiresAt: number;
  /** 中文：最近一次读取状态时观察到的时间，用于抵御简单回拨系统时钟。 */
  lastSeenAt: number;
};

/** 中文：试用记录以应用版本为键；升级不覆盖旧版本的到期记录。 */
type PersistedTrialRecords = {
  /** 中文：按桌面应用版本号区分的本机试用窗口记录。 */
  versions: Record<string, VersionTrialRecord>;
};

/** 中文：供主进程本机文件和单元测试内存夹具复用的最小存储契约。 */
export type SoftwareTrialStorage = {
  /** 中文：读取持久化内容；尚无记录时返回 null。 */
  read: () => Promise<string | null>;
  /** 中文：原子替换持久化内容。 */
  write: (content: string) => Promise<void>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeTrialRecord = (value: unknown): VersionTrialRecord | null => {
  if (!isRecord(value)) return null;
  const { startedAt, expiresAt, lastSeenAt } = value;
  if (
    typeof startedAt !== 'number' ||
    typeof expiresAt !== 'number' ||
    typeof lastSeenAt !== 'number' ||
    !Number.isFinite(startedAt) ||
    !Number.isFinite(expiresAt) ||
    !Number.isFinite(lastSeenAt) ||
    expiresAt - startedAt !== SOFTWARE_TRIAL_DURATION_MS ||
    lastSeenAt < startedAt
  ) {
    return null;
  }
  return { startedAt, expiresAt, lastSeenAt };
};

const parseRecords = (raw: string | null): PersistedTrialRecords => {
  if (!raw) return { versions: {} };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.versions))
      return { versions: {} };
    const versions: Record<string, VersionTrialRecord> = {};
    for (const [version, record] of Object.entries(parsed.versions)) {
      const normalized = normalizeTrialRecord(record);
      if (normalized) versions[version] = normalized;
    }
    return { versions };
  } catch {
    return { versions: {} };
  }
};

/** 中文：按当前版本首次启动时间固定试用到期点，并防止简单回拨系统时间续期。 */
export const createSoftwareTrialStore = (input: {
  /** 中文：Electron package version；不同版本拥有独立的试用窗口。 */
  version: string;
  /** 中文：本机持久化适配器；生产环境写入 Electron userData。 */
  storage: SoftwareTrialStorage;
  /** 中文：可注入时钟，仅用于确定性测试。 */
  now?: () => number;
}) => {
  const now = input.now ?? Date.now;

  return {
    getStatus: async (): Promise<SoftwareTrialStatus> => {
      const records = parseRecords(await input.storage.read());
      const observedNow = now();
      const existing = records.versions[input.version];
      const record = existing ?? {
        startedAt: observedNow,
        expiresAt: observedNow + SOFTWARE_TRIAL_DURATION_MS,
        lastSeenAt: observedNow,
      };
      const effectiveNow = Math.max(observedNow, record.lastSeenAt);
      const updated = { ...record, lastSeenAt: effectiveNow };
      records.versions[input.version] = updated;
      await input.storage.write(JSON.stringify(records));
      return {
        appVersion: input.version,
        startedAt: updated.startedAt,
        expiresAt: updated.expiresAt,
        remainingMs: Math.max(0, updated.expiresAt - effectiveNow),
        isExpired: effectiveNow >= updated.expiresAt,
      };
    },
  };
};
