// 中文：本机 Qdrant 评测的目标校验、集合隔离和阶段耗时汇总。

/** 中文：允许统计的单阶段毫秒数集合。 */
export interface StageDurationSummary {
  /** 中文：采集到的调用次数。 */
  count: number;
  /** 中文：总耗时，单位为毫秒。 */
  totalMs: number;
  /** 中文：平均耗时，单位为毫秒。 */
  averageMs: number;
  /** 中文：中位耗时，单位为毫秒。 */
  medianMs: number;
  /** 中文：第 95 百分位耗时，单位为毫秒。 */
  p95Ms: number;
  /** 中文：单次最大耗时，单位为毫秒。 */
  maxMs: number;
}

/** 中文：只接受 HTTP loopback 地址，防止评测误连远程服务。 */
export const assertLoopbackHttpUrl = (
  /** 中文：待校验的本机 Ollama 或 Qdrant 服务地址。 */
  value: string
): URL => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('benchmark_target_must_be_local_http');
  }
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]', '::1'].includes(url.hostname) ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    throw new Error('benchmark_target_must_be_local_http');
  }
  return url;
};

/** 中文：生成本轮独占的 Qdrant 集合名前缀。 */
export const buildBenchmarkCollectionPrefix = (
  /** 中文：本轮随机运行身份，只允许 ASCII 字母、数字和分隔符。 */
  runId: string
): string => {
  const safeRunId = runId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  if (!safeRunId) throw new Error('benchmark_run_id_invalid');
  return `ai-interviewer-memory-bench-${safeRunId}`;
};

/** 中文：只返回本轮唯一前缀拥有的集合，避免删除应用知识库。 */
export const benchmarkCollectionsToDelete = (
  /** 中文：Qdrant 当前报告的全部集合名。 */
  collectionNames: string[],
  /** 中文：由本轮唯一运行身份生成的集合名前缀。 */
  prefix: string
): string[] => collectionNames.filter(name => name.startsWith(`${prefix}-`));

/** 中文：计算单阶段耗时分布，P95 使用 nearest-rank 定义。 */
export const summarizeDurations = (
  /** 中文：同一业务阶段采集的非负毫秒耗时。 */
  durations: number[]
): StageDurationSummary => {
  if (durations.some(duration => !Number.isFinite(duration) || duration < 0)) {
    throw new Error('benchmark_duration_invalid');
  }
  if (durations.length === 0) {
    return {
      count: 0,
      totalMs: 0,
      averageMs: 0,
      medianMs: 0,
      p95Ms: 0,
      maxMs: 0,
    };
  }
  const sorted = [...durations].sort((left, right) => left - right);
  const totalMs = durations.reduce((sum, duration) => sum + duration, 0);
  const percentile = (fraction: number): number =>
    sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
  const round = (value: number): number => Math.round(value * 100) / 100;
  return {
    count: durations.length,
    totalMs: round(totalMs),
    averageMs: round(totalMs / durations.length),
    medianMs: round(percentile(0.5)),
    p95Ms: round(percentile(0.95)),
    maxMs: round(sorted[sorted.length - 1] ?? 0),
  };
};
