import type { AiCapabilityDomain, AiCapabilitySource } from './capabilityRoute';

/** 中文：公共用量事件允许的计费/观测单位。 */
export type AiCapabilityUsageUnit = 'token' | 'second' | 'request' | 'char';

/** 中文：公共层对用量真实性的判断，不把估算值伪装成 Provider 实报。 */
export type AiCapabilityUsageSource = 'provider' | 'estimated' | 'zero';

/** 中文：不同 AI 能力统一使用的最小用量摘要。 */
export type AiCapabilityUsage = {
  /** 中文：本次摘要的用量单位。 */
  unit: AiCapabilityUsageUnit;
  /** 中文：该单位下的总数量；token 由输入和输出组成。 */
  quantity: number;
  /** 中文：可选的输入 token 数量；非 token 能力不填写。 */
  inputQuantity?: number;
  /** 中文：可选的输出 token 数量；非 token 能力不填写。 */
  outputQuantity?: number;
};

/** 中文：Provider 或能力层可以交给公共归一化器的用量字段。 */
export type AiCapabilityUsageInput = {
  /** 中文：显式声明用量单位；缺失时只根据无歧义的别名推断。 */
  unit?: AiCapabilityUsageUnit;
  /** 中文：已经归一化的总数量。 */
  quantity?: number;
  /** 中文：已经归一化的输入 token 数量。 */
  inputQuantity?: number;
  /** 中文：已经归一化的输出 token 数量。 */
  outputQuantity?: number;
  /** 中文：Provider 常见的输入 token 字段。 */
  inputTokens?: number;
  /** 中文：Provider 常见的输出 token 字段。 */
  outputTokens?: number;
  /** 中文：Provider 常见的总 token 字段。 */
  totalTokens?: number;
  /** 中文：Provider 常见的音频时长字段，单位为秒。 */
  seconds?: number;
};

/** 中文：公共生命周期使用的用量事件阶段。 */
export type AiCapabilityUsagePhase = 'active' | 'terminal';

/** 中文：跨 LLM、Embedding、STT、OCR 的统一用量观察事件。 */
export type AiCapabilityUsageEvent = {
  /** 中文：事件所属的能力域，不携带具体业务页面语义。 */
  domain: AiCapabilityDomain;
  /** 中文：能力域内稳定的操作名称。 */
  operation: string;
  /** 中文：本次实际执行的 Provider 标识。 */
  providerId: string;
  /** 中文：本次实际执行的模型标识；非模型能力可以为空。 */
  model?: string;
  /** 中文：本次请求使用的 BYOK、Server 或本地资源来源。 */
  source: AiCapabilitySource;
  /** 中文：请求的稳定关联键，用于把 active 与 terminal 事件配对。 */
  requestKey: string;
  /** 中文：同一业务作用域内的并发隔离键。 */
  scopeKey?: string;
  /** 中文：可选的业务聚合分组键；不参与能力执行和 Provider 选择。 */
  groupId?: string;
  /** 中文：可选的业务任务类型元数据；不参与能力执行和 Provider 选择。 */
  taskType?: string;
  /** 中文：控制面或 Provider 生成的链路追踪标识。 */
  traceId?: string;
  /** 中文：事件处于进行中还是已经结束。 */
  phase: AiCapabilityUsagePhase;
  /** 中文：与公共生命周期对应的状态。 */
  state: 'started' | 'succeeded' | 'failed' | 'cancelled' | 'timeout';
  /** 中文：本事件携带的统一用量摘要；缺失实报时明确为估算或零。 */
  usage: AiCapabilityUsage;
  /** 中文：用量摘要来自 Provider、客户端估算还是明确零值。 */
  usageSource: AiCapabilityUsageSource;
};

/** 中文：公共能力执行器向调试、指标或 UI 投影发送用量事件的函数。 */
export type AiCapabilityUsageObserver = (event: AiCapabilityUsageEvent) => void;

/** 中文：公共层解析一次终态用量后得到的摘要及其可信来源。 */
export type AiCapabilityUsageResolution = {
  /** 中文：本次公共事件使用的归一化用量。 */
  usage: AiCapabilityUsage;
  /** 中文：该用量来自 Provider 实报、客户端估算或明确零值。 */
  usageSource: AiCapabilityUsageSource;
};

const readNonNegativeFinite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;

const resolveTokenUsage = (
  input: AiCapabilityUsageInput
): AiCapabilityUsage | undefined => {
  const inputQuantity = readNonNegativeFinite(
    input.inputQuantity ?? input.inputTokens
  );
  const outputQuantity = readNonNegativeFinite(
    input.outputQuantity ?? input.outputTokens
  );
  const declaredQuantity = readNonNegativeFinite(
    input.quantity ?? input.totalTokens
  );
  const componentQuantity =
    inputQuantity !== undefined || outputQuantity !== undefined
      ? (inputQuantity ?? 0) + (outputQuantity ?? 0)
      : undefined;
  const quantity = declaredQuantity ?? componentQuantity;
  if (quantity === undefined) {
    return undefined;
  }
  return {
    unit: 'token',
    quantity,
    ...(inputQuantity !== undefined ? { inputQuantity } : {}),
    ...(outputQuantity !== undefined ? { outputQuantity } : {}),
  };
};

/**
 * 将 Provider 的别名用量转换为能力无关的摘要。
 *
 * 没有明确单位且只有 quantity 时不做猜测，避免把未知数据误记为 token
 * 或秒数；调用方可以通过 unit 显式声明该字段的语义。
 */
export const normalizeAiCapabilityUsage = (
  input: AiCapabilityUsageInput | null | undefined
): AiCapabilityUsage | undefined => {
  if (!input) {
    return undefined;
  }

  if (input.unit === 'token') {
    return resolveTokenUsage(input);
  }

  if (input.unit === 'second') {
    const quantity = readNonNegativeFinite(input.quantity ?? input.seconds);
    return quantity === undefined ? undefined : { unit: 'second', quantity };
  }

  if (input.unit === 'char') {
    const quantity = readNonNegativeFinite(input.quantity);
    return quantity === undefined ? undefined : { unit: 'char', quantity };
  }

  if (input.unit === 'request') {
    const quantity = readNonNegativeFinite(input.quantity);
    return quantity === undefined ? undefined : { unit: 'request', quantity };
  }

  const seconds = readNonNegativeFinite(input.seconds);
  if (seconds !== undefined) {
    return { unit: 'second', quantity: seconds };
  }
  const hasTokenSpecificField =
    input.inputQuantity !== undefined ||
    input.outputQuantity !== undefined ||
    input.inputTokens !== undefined ||
    input.outputTokens !== undefined ||
    input.totalTokens !== undefined;
  return hasTokenSpecificField ? resolveTokenUsage(input) : undefined;
};

/**
 * 按 Provider 实报、可靠估算、明确零值的顺序解析公共用量。
 *
 * 该顺序由所有能力共用，调用方只需声明缺失实报时的单位，不需要各自
 * 复制“有没有 usage、如何标记来源、没有时如何结束”的判断。
 */
export const resolveAiCapabilityUsage = (input: {
  /** 中文：Provider 返回的原始用量；错误终态可以为空。 */
  providerUsage?: AiCapabilityUsageInput | null;
  /** 中文：能力层可提供的客户端估算值。 */
  estimatedUsage?: AiCapabilityUsageInput | null;
  /** 中文：无实报和估算时必须显式指定的零值单位。 */
  usageUnit?: AiCapabilityUsageUnit;
}): AiCapabilityUsageResolution => {
  const providerUsage = normalizeAiCapabilityUsage(input.providerUsage);
  if (providerUsage) {
    return { usage: providerUsage, usageSource: 'provider' };
  }
  const estimatedUsage = normalizeAiCapabilityUsage(input.estimatedUsage);
  if (estimatedUsage) {
    return { usage: estimatedUsage, usageSource: 'estimated' };
  }
  return {
    usage: createZeroAiCapabilityUsage(input.usageUnit ?? 'request'),
    usageSource: 'zero',
  };
};

/** 中文：当 Provider 没有可靠实报时，输出显式零值并保留终态。 */
export const createZeroAiCapabilityUsage = (
  /** 中文：调用方根据能力语义指定零值单位，禁止公共层猜测。 */
  unit: AiCapabilityUsageUnit
): AiCapabilityUsage => ({
  unit,
  quantity: 0,
});
