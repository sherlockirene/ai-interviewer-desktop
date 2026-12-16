import type {
  AiRequestCancelPolicy,
  AiRequestCancelReason,
  AiTaskType,
} from 'lib/ai/types';

/** 只表示请求被新请求替代的公共丢弃原因。 */
export type AiTaskDiscardReason = 'superseded';

/** 创建一次任务生命周期闸门所需的公共请求参数。 */
export type CreateAiTaskLifecycleInput = {
  /** 当前任务的稳定类型，只用于生成缺省作用域和诊断。 */
  taskType: AiTaskType;
  /** 当前请求在所属业务编排器中的编号。 */
  requestId: number;
  /** 同一业务作用域内用于替代隔离的稳定键。 */
  scopeKey?: string;
  /** 同一作用域出现新请求时的公共并发策略。 */
  cancelPolicy?: AiRequestCancelPolicy;
  /** 读取当前请求是否仍在传输中；取消/超时也可能使它变为 false。 */
  isRequestActive?: () => boolean;
  /** 读取当前请求的取消来源，用于区分用户取消、超时和替代。 */
  getCancelReason?: () => AiRequestCancelReason | undefined;
};

/** 公共生命周期闸门；任务层只调用能力，不判断具体任务类型。 */
export type AiTaskLifecycle = {
  /** 当前请求的稳定作用域键。 */
  readonly scopeKey: string;
  /** 当前请求的本地编号。 */
  readonly requestId: number;
  /** 跨应用重启仍可比较的持久化提交版本；不用于 UI 取消或替代判断。 */
  readonly commitVersion: number;
  /** 返回旧请求是否应被公共层丢弃。 */
  discardReason: () => AiTaskDiscardReason | undefined;
  /** 判断当前原始流事件能否进入展示或任务适配器。 */
  canReceiveStreamEvent: () => boolean;
  /** 判断当前请求能否交付一次完成/失败终态。 */
  canDeliverTerminal: () => boolean;
  /** 判断当前结果能否写入业务 UI、状态或持久化。 */
  canCommit: () => boolean;
  /** 原子地占用一次终态交付名额，防止 done/error 重复收口。 */
  acceptTerminal: () => boolean;
  /** 原子地占用一次 discarded 终态交付名额；失效请求也必须完成自身收口。 */
  acceptDiscardedTerminal: () => boolean;
  /** 原子地占用一次最终提交资格，防止业务持久化重复执行。 */
  acceptCommit: () => boolean;
  /** 中文：业务交付完成后释放本次请求记录，防止作用域表残留。 */
  release?: () => void;
};

type LifecycleRecord = {
  /** 创建时所属作用域的代数。 */
  epoch: number;
  /** 创建本记录时的生命周期参数。 */
  input: CreateAiTaskLifecycleInput;
  /** 是否已经交付过 done/error 终态。 */
  terminalAccepted: boolean;
  /** 是否已经占用过最终提交资格。 */
  commitAccepted: boolean;
  /** 中文：交付完成后已释放，释放后的句柄不能再接收或提交。 */
  released: boolean;
};

type ScopeState = {
  /** 每次 supersede 递增；旧句柄通过代数判断自己是否失效。 */
  epoch: number;
  /** 中文：仍有未完成业务交付的请求记录，用于安全删除作用域表项。 */
  activeRecords: Set<LifecycleRecord>;
};

const scopeStates = new Map<string, ScopeState>();

let lastCommitVersion = 0;

/** 生成跨进程可比较的提交版本；同一毫秒内也保持严格递增。 */
const nextAiTaskCommitVersion = (): number => {
  const wallClockVersion = Date.now();
  lastCommitVersion = Math.max(wallClockVersion, lastCommitVersion + 1);
  return lastCommitVersion;
};

const resolveScopeKey = (input: CreateAiTaskLifecycleInput): string =>
  input.scopeKey?.trim() || `${input.taskType}:request:${input.requestId}`;

const readExternalCancelReason = (
  /** 当前生命周期记录。 */
  record: LifecycleRecord
): AiRequestCancelReason | undefined => record.input.getCancelReason?.();

const isExternallyActive = (
  /** 当前生命周期记录。 */
  record: LifecycleRecord
): boolean => record.input.isRequestActive?.() ?? true;

const isRecordSuperseded = (
  /** 当前生命周期记录。 */
  record: LifecycleRecord,
  /** 当前作用域状态。 */
  scopeState: ScopeState
): boolean => {
  const cancelReason = readExternalCancelReason(record);
  if (cancelReason === 'superseded') {
    return true;
  }
  // 旧业务未提供取消来源时，inactive 只能按旧请求处理，避免旧回调污染新状态。
  if (!isExternallyActive(record) && cancelReason === undefined) {
    return true;
  }
  return record.epoch !== scopeState.epoch;
};

const getOrCreateScopeState = (scopeKey: string): ScopeState => {
  const existing = scopeStates.get(scopeKey);
  if (existing) {
    return existing;
  }
  const created: ScopeState = { epoch: 0, activeRecords: new Set() };
  scopeStates.set(scopeKey, created);
  return created;
};

/** 创建一个跨等待式、流式和异步提交共用的请求生命周期闸门。 */
export const createAiTaskLifecycle = (
  /** 当前请求的公共生命周期参数。 */
  input: CreateAiTaskLifecycleInput
): AiTaskLifecycle => {
  const scopeKey = resolveScopeKey(input);
  const scopeState = getOrCreateScopeState(scopeKey);
  if (input.cancelPolicy !== 'parallel') {
    scopeState.epoch += 1;
  }
  const record: LifecycleRecord = {
    epoch: scopeState.epoch,
    input,
    terminalAccepted: false,
    commitAccepted: false,
    released: false,
  };
  const commitVersion = nextAiTaskCommitVersion();
  scopeState.activeRecords.add(record);

  const release = (): void => {
    if (record.released) {
      return;
    }
    record.released = true;
    scopeState.activeRecords.delete(record);
    if (
      scopeState.activeRecords.size === 0 &&
      scopeStates.get(scopeKey) === scopeState
    ) {
      scopeStates.delete(scopeKey);
    }
  };

  const discardReason = (): AiTaskDiscardReason | undefined =>
    isRecordSuperseded(record, scopeState) ? 'superseded' : undefined;

  return {
    scopeKey,
    requestId: input.requestId,
    commitVersion,
    discardReason,
    canReceiveStreamEvent: () => {
      if (record.released) {
        return false;
      }
      if (discardReason()) {
        return false;
      }
      if (!isExternallyActive(record)) {
        return false;
      }
      return readExternalCancelReason(record) === undefined;
    },
    canDeliverTerminal: () =>
      !record.released &&
      discardReason() === undefined &&
      !record.terminalAccepted,
    canCommit: () => !record.released && discardReason() === undefined,
    acceptTerminal: () => {
      if (
        record.released ||
        discardReason() !== undefined ||
        record.terminalAccepted
      ) {
        return false;
      }
      record.terminalAccepted = true;
      return true;
    },
    acceptDiscardedTerminal: () => {
      if (
        record.released ||
        discardReason() === undefined ||
        record.terminalAccepted
      ) {
        return false;
      }
      record.terminalAccepted = true;
      return true;
    },
    acceptCommit: () => {
      if (
        record.released ||
        discardReason() !== undefined ||
        record.commitAccepted
      ) {
        return false;
      }
      record.commitAccepted = true;
      return true;
    },
    release,
  };
};
