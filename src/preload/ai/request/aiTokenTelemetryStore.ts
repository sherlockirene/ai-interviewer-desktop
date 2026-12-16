// Aggregates request-scoped AI token telemetry into active and completed views.
import type {
  AiTaskType,
  AiTokenTelemetry,
  AiTokenTelemetryFilter,
  AiTokenTelemetrySnapshot,
} from 'lib/ai/types';
import type { AiCapabilityUsageEvent } from 'shared/ai/capabilityUsage';

export type AiTokenTelemetryLifecycle =
  /** 请求正在执行。 */
  | 'active'
  /** 请求正常完成。 */
  | 'completed'
  /** 请求因 Provider 或任务错误失败。 */
  | 'failed'
  /** 请求被用户主动取消。 */
  | 'cancelled'
  /** 请求超过公共超时预算。 */
  | 'timeout'
  /** 同一作用域的新请求替代旧请求。 */
  | 'superseded'
  /** 请求结果被明确丢弃，不再提供快照。 */
  | 'discarded';

export type AiTokenTelemetryUpdate = {
  /** 当前单次 AI 请求的稳定键。 */
  requestKey: string;
  /** 当前请求所属的会话或请求作用域。 */
  scopeKey?: string;
  /** 当前请求所属的业务分组。 */
  groupId?: string;
  /** 当前请求的稳定任务类型。 */
  taskType?: AiTaskType;
  /** 本次更新对应的公共请求生命周期。 */
  lifecycle: AiTokenTelemetryLifecycle;
  /** 当前生命周期下的 token 快照；discarded 时为 null。 */
  snapshot: AiTokenTelemetrySnapshot;
};

type AiTokenTelemetryStore = {
  /** 发布一次请求级 telemetry 生命周期更新。 */
  publish: (update: AiTokenTelemetryUpdate) => void;
  /** 中文：把公共 token 用量事件投影为旧 Token 查询接口的快照。 */
  publishCapabilityUsageEvent: (event: AiCapabilityUsageEvent) => void;
  /** 按请求、作用域、分组或任务类型读取快照。 */
  getSnapshot: (filter?: AiTokenTelemetryFilter) => AiTokenTelemetrySnapshot;
  /** 订阅符合过滤条件的聚合快照，并返回取消订阅函数。 */
  subscribe: (
    listener: (snapshot: AiTokenTelemetrySnapshot) => void,
    filter?: AiTokenTelemetryFilter
  ) => () => void;
};

type AiTokenTelemetryRequestMeta = {
  /** 当前请求的稳定键。 */
  requestKey: string;
  /** 当前请求所属的会话或作用域。 */
  scopeKey?: string;
  /** 当前请求所属的业务分组。 */
  groupId?: string;
  /** 当前请求的稳定任务类型。 */
  taskType?: AiTaskType;
};

type TerminalTelemetryRecord = {
  /** 终态时对应的请求身份。 */
  meta: AiTokenTelemetryRequestMeta;
  /** 终态时保存的 token 快照。 */
  snapshot: AiTokenTelemetrySnapshot;
  /** 用于选择最新终态请求的单调序号。 */
  sequence: number;
};

const toTokenTelemetryLifecycle = (
  /** 中文：公共能力用量事件的生命周期状态。 */
  event: AiCapabilityUsageEvent
): AiTokenTelemetryLifecycle => {
  if (event.phase === 'active') {
    return 'active';
  }
  if (event.state === 'succeeded') return 'completed';
  if (event.state === 'cancelled') return 'cancelled';
  if (event.state === 'timeout') return 'timeout';
  return 'failed';
};

/** 中文：将能力无关 token 摘要投影为历史 Token Telemetry 结构。 */
const toTokenTelemetrySnapshot = (
  /** 中文：只接收 token 单位的公共事件。 */
  event: AiCapabilityUsageEvent
): AiTokenTelemetry => {
  const inputQuantity = event.usage.inputQuantity;
  const outputQuantity = event.usage.outputQuantity;
  const quantity = event.usage.quantity;
  const estimatedInputTokens = inputQuantity ?? 0;
  const estimatedOutputTokens =
    outputQuantity ?? (inputQuantity === undefined ? quantity : 0);
  const hasProviderComponents =
    event.usageSource === 'provider' &&
    inputQuantity !== undefined &&
    outputQuantity !== undefined;
  const snapshot: AiTokenTelemetry = {
    estimatedInputTokens,
    estimatedOutputTokens,
    source:
      event.usageSource === 'provider'
        ? hasProviderComponents
          ? 'provider_usage'
          : 'fallback_total_only'
        : 'estimated',
    ...(inputQuantity !== undefined && event.usageSource === 'provider'
      ? { actualInputTokens: inputQuantity }
      : {}),
    ...(outputQuantity !== undefined && event.usageSource === 'provider'
      ? { actualOutputTokens: outputQuantity }
      : {}),
    ...(event.model ? { model: event.model } : {}),
    ...(event.source === 'byok' || event.source === 'server'
      ? { providerSource: event.source }
      : {}),
  };
  if (
    event.usageSource === 'provider' &&
    !hasProviderComponents &&
    quantity !== undefined
  ) {
    snapshot.actualOutputTokens = quantity;
  }
  return snapshot;
};

const sumValue = (
  /** 参与聚合的请求快照列表。 */
  snapshots: AiTokenTelemetrySnapshot[],
  /** 要累加的 token 字段。 */
  key:
    | 'estimatedInputTokens'
    | 'estimatedOutputTokens'
    | 'actualInputTokens'
    | 'actualOutputTokens'
    | 'actualTextInputTokens'
    | 'actualImageInputTokens'
    | 'actualAudioInputTokens'
    | 'actualVideoInputTokens'
    | 'actualCachedInputTokens'
): number | undefined => {
  let found = false;
  let total = 0;
  for (const snapshot of snapshots) {
    const value = snapshot?.[key];
    if (typeof value !== 'number') {
      continue;
    }
    found = true;
    total += value;
  }
  return found ? total : undefined;
};

const aggregateSnapshots = (
  snapshots: AiTokenTelemetrySnapshot[]
): AiTokenTelemetrySnapshot => {
  if (snapshots.length === 0) {
    return null;
  }

  const estimatedInputTokens = sumValue(snapshots, 'estimatedInputTokens') ?? 0;
  const estimatedOutputTokens =
    sumValue(snapshots, 'estimatedOutputTokens') ?? 0;
  const actualInputTokens = sumValue(snapshots, 'actualInputTokens');
  const actualOutputTokens = sumValue(snapshots, 'actualOutputTokens');

  const allProviderUsage = snapshots.every(
    snapshot => snapshot?.source === 'provider_usage'
  );
  const hasFallbackTotalOnly = snapshots.some(
    snapshot => snapshot?.source === 'fallback_total_only'
  );

  // 聚合只有在所有请求元数据一致时才保留，避免把不同 Provider 误显示成同一请求。
  const providers = snapshots
    .map(snapshot => snapshot?.provider)
    .filter(
      (provider): provider is NonNullable<AiTokenTelemetry['provider']> =>
        provider !== undefined
    );
  const firstProvider = providers[0];
  const hasSameProvider =
    providers.length === snapshots.length &&
    firstProvider !== undefined &&
    providers.every(
      provider =>
        provider.id === firstProvider.id &&
        provider.displayName === firstProvider.displayName
    );
  const models = snapshots
    .map(snapshot => snapshot?.model)
    .filter((model): model is string => model !== undefined);
  const firstModel = models[0];
  const hasSameModel =
    models.length === snapshots.length &&
    firstModel !== undefined &&
    models.every(model => model === firstModel);
  const providerSources = snapshots
    .map(snapshot => snapshot?.providerSource)
    .filter(
      (source): source is NonNullable<AiTokenTelemetry['providerSource']> =>
        source !== undefined
    );
  const firstProviderSource = providerSources[0];
  const hasSameProviderSource =
    providerSources.length === snapshots.length &&
    firstProviderSource !== undefined &&
    providerSources.every(source => source === firstProviderSource);

  // 多请求聚合时，多模态明细必须按请求累加；原始 payload 没有可安全聚合的语义。
  const textInputTokens = sumValue(snapshots, 'actualTextInputTokens');
  const imageInputTokens = sumValue(snapshots, 'actualImageInputTokens');
  const audioInputTokens = sumValue(snapshots, 'actualAudioInputTokens');
  const videoInputTokens = sumValue(snapshots, 'actualVideoInputTokens');
  const cachedInputTokens = sumValue(snapshots, 'actualCachedInputTokens');
  const rawUsagePayload =
    snapshots.length === 1 ? snapshots[0]?.rawUsagePayload : undefined;

  const result: AiTokenTelemetry = {
    estimatedInputTokens,
    estimatedOutputTokens,
    ...(typeof actualInputTokens === 'number' ? { actualInputTokens } : {}),
    ...(typeof actualOutputTokens === 'number' ? { actualOutputTokens } : {}),
    ...(typeof textInputTokens === 'number'
      ? { actualTextInputTokens: textInputTokens }
      : {}),
    ...(typeof imageInputTokens === 'number'
      ? { actualImageInputTokens: imageInputTokens }
      : {}),
    ...(typeof audioInputTokens === 'number'
      ? { actualAudioInputTokens: audioInputTokens }
      : {}),
    ...(typeof videoInputTokens === 'number'
      ? { actualVideoInputTokens: videoInputTokens }
      : {}),
    ...(typeof cachedInputTokens === 'number'
      ? { actualCachedInputTokens: cachedInputTokens }
      : {}),
    ...(rawUsagePayload !== undefined ? { rawUsagePayload } : {}),
    source: allProviderUsage
      ? 'provider_usage'
      : hasFallbackTotalOnly
        ? 'fallback_total_only'
        : 'estimated',
    ...(hasSameModel ? { model: firstModel } : {}),
    ...(hasSameProviderSource ? { providerSource: firstProviderSource } : {}),
  };

  if (hasSameProvider) {
    result.provider = firstProvider;
  }

  return result;
};

const matchesFilter = (
  /** 待匹配的请求身份。 */
  meta: AiTokenTelemetryRequestMeta,
  /** 请求级、会话级或聚合级查询条件。 */
  filter?: AiTokenTelemetryFilter
): boolean =>
  (!filter?.requestKey || meta.requestKey === filter.requestKey) &&
  (!filter?.scopeKey || meta.scopeKey === filter.scopeKey) &&
  (!filter?.groupId || meta.groupId === filter.groupId) &&
  (!filter?.taskType || meta.taskType === filter.taskType);

export const createAiTokenTelemetryStore = (): AiTokenTelemetryStore => {
  const activeSnapshots = new Map<string, AiTokenTelemetrySnapshot>();
  const requestMetaByKey = new Map<string, AiTokenTelemetryRequestMeta>();
  const listeners = new Set<{
    listener: (snapshot: AiTokenTelemetrySnapshot) => void;
    filter?: AiTokenTelemetryFilter;
  }>();
  let lastTerminalRecord: TerminalTelemetryRecord | null = null;
  let completionSequence = 0;
  const lastTerminalByRequestKey = new Map<string, TerminalTelemetryRecord>();

  const getFilteredActiveSnapshots = (
    filter?: AiTokenTelemetryFilter
  ): AiTokenTelemetrySnapshot[] => {
    const snapshots: AiTokenTelemetrySnapshot[] = [];
    for (const [requestKey, snapshot] of activeSnapshots.entries()) {
      const meta = requestMetaByKey.get(requestKey);
      if (!meta || !matchesFilter(meta, filter)) {
        continue;
      }
      snapshots.push(snapshot);
    }
    return snapshots;
  };

  const getLastTerminalSnapshot = (
    /** 请求级、会话级或聚合级查询条件。 */
    filter?: AiTokenTelemetryFilter
  ): AiTokenTelemetrySnapshot => {
    if (!filter) {
      return lastTerminalRecord?.snapshot ?? null;
    }
    let latest: TerminalTelemetryRecord | undefined;
    for (const record of lastTerminalByRequestKey.values()) {
      if (
        matchesFilter(record.meta, filter) &&
        (!latest || record.sequence > latest.sequence)
      ) {
        latest = record;
      }
    }
    return latest?.snapshot ?? null;
  };

  const publishSnapshot = () => {
    for (const entry of listeners) {
      const nextSnapshot =
        aggregateSnapshots(getFilteredActiveSnapshots(entry.filter)) ??
        getLastTerminalSnapshot(entry.filter);
      entry.listener(nextSnapshot);
    }
  };

  const publish = (update: AiTokenTelemetryUpdate): void => {
    const previousMeta = requestMetaByKey.get(update.requestKey);
    const nextMeta: AiTokenTelemetryRequestMeta = {
      requestKey: update.requestKey,
      ...(previousMeta?.scopeKey !== undefined
        ? { scopeKey: previousMeta.scopeKey }
        : {}),
      ...(previousMeta?.groupId !== undefined
        ? { groupId: previousMeta.groupId }
        : {}),
      ...(previousMeta?.taskType !== undefined
        ? { taskType: previousMeta.taskType }
        : {}),
      ...(update.scopeKey !== undefined ? { scopeKey: update.scopeKey } : {}),
      ...(update.groupId !== undefined ? { groupId: update.groupId } : {}),
      ...(update.taskType !== undefined ? { taskType: update.taskType } : {}),
    };
    requestMetaByKey.set(update.requestKey, nextMeta);
    if (update.lifecycle === 'active') {
      activeSnapshots.set(update.requestKey, update.snapshot);
    } else {
      activeSnapshots.delete(update.requestKey);
      if (update.lifecycle !== 'discarded') {
        const record: TerminalTelemetryRecord = {
          meta: nextMeta,
          snapshot: update.snapshot,
          sequence: ++completionSequence,
        };
        lastTerminalRecord = record;
        lastTerminalByRequestKey.set(update.requestKey, record);
      }
    }
    publishSnapshot();
  };

  return {
    publish,
    publishCapabilityUsageEvent: event => {
      if (event.domain !== 'ai' || event.usage.unit !== 'token') {
        return;
      }
      const lifecycle = toTokenTelemetryLifecycle(event);
      publish({
        requestKey: event.requestKey,
        ...(event.scopeKey !== undefined ? { scopeKey: event.scopeKey } : {}),
        ...(event.groupId !== undefined ? { groupId: event.groupId } : {}),
        ...(event.taskType !== undefined
          ? { taskType: event.taskType as AiTaskType }
          : {}),
        lifecycle,
        snapshot: toTokenTelemetrySnapshot(event),
      });
    },
    getSnapshot: filter =>
      aggregateSnapshots(getFilteredActiveSnapshots(filter)) ??
      getLastTerminalSnapshot(filter),
    subscribe: (listener, filter) => {
      const entry = {
        listener,
        filter,
      };
      listeners.add(entry);
      listener(
        aggregateSnapshots(getFilteredActiveSnapshots(filter)) ??
          getLastTerminalSnapshot(filter)
      );
      return () => {
        listeners.delete(entry);
      };
    },
  };
};
