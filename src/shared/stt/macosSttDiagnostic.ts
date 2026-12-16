// macOS STT 各层共享的隐私安全诊断元数据。

export type MacosSttTextRelation =
  | 'initial'
  | 'same'
  | 'extends'
  | 'overlap'
  | 'rewrite';

/** 中文注释：仅显式开启高频、脱敏的 macOS STT 分段诊断，避免污染普通开发日志。 */
export const isMacosSttDiagnosticEnabled = (): boolean =>
  process.env.MACOS_STT_DIAGNOSTIC === '1';

/** 诊断输入只在内存中短暂持有文本，输出结构绝不包含文本原文。 */
export type MacosSttDiagnosticInput = {
  sessionId: string;
  eventSeq: number;
  kind: 'partial' | 'final';
  text: string;
  baseline?: string;
  decision?: string;
  outputText?: string;
};

/** 可安全写入日志的关联字段，用于逐层定位重复发生的位置。 */
export type MacosSttDiagnosticMeta = {
  sessionId: string;
  eventSeq: number;
  kind: 'partial' | 'final';
  sourceLength: number;
  sourceHash: string;
  relation: MacosSttTextRelation;
  decision?: string;
  outputLength?: number;
  outputHash?: string;
};

/** 归并输出与 Pending 写入之间的短生命周期关联标识。 */
export type MacosSttDiagnosticCorrelation = {
  sessionId: string;
  eventSeq: number;
};

const PROCESS_HASH_SALT = `${Date.now().toString(36)}-${Math.random()
  .toString(36)
  .slice(2)}`;
const outputCorrelations = new Map<string, MacosSttDiagnosticCorrelation>();
const MAX_OUTPUT_CORRELATIONS = 256;

const normalizeComparableText = (text: string): string =>
  text
    .normalize('NFKC')
    .replace(/[\p{P}\p{S}\s]/gu, '')
    .toLocaleLowerCase();

const hashText = (text: string): string => {
  const source = `${PROCESS_HASH_SALT}:${text}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

const hasSuffixPrefixOverlap = (baseline: string, text: string): boolean => {
  const limit = Math.min(baseline.length, text.length);
  for (let size = limit; size > 0; size -= 1) {
    if (baseline.slice(-size) === text.slice(0, size)) {
      return true;
    }
  }
  return false;
};

export const resolveMacosSttTextRelation = (
  baseline: string,
  text: string
): MacosSttTextRelation => {
  const normalizedBaseline = normalizeComparableText(baseline);
  const normalizedText = normalizeComparableText(text);
  if (!normalizedBaseline) {
    return 'initial';
  }
  if (normalizedBaseline === normalizedText) {
    return 'same';
  }
  if (normalizedText.startsWith(normalizedBaseline)) {
    return 'extends';
  }
  if (hasSuffixPrefixOverlap(normalizedBaseline, normalizedText)) {
    return 'overlap';
  }
  return 'rewrite';
};

export const buildMacosSttDiagnosticMeta = (
  input: MacosSttDiagnosticInput
): MacosSttDiagnosticMeta => {
  const outputText = input.outputText;
  return {
    sessionId: input.sessionId,
    eventSeq: input.eventSeq,
    kind: input.kind,
    sourceLength: input.text.length,
    sourceHash: hashText(input.text),
    relation: resolveMacosSttTextRelation(input.baseline ?? '', input.text),
    ...(input.decision ? { decision: input.decision } : {}),
    ...(outputText !== undefined
      ? {
          outputLength: outputText.length,
          outputHash: hashText(outputText),
        }
      : {}),
  };
};

export const createMacosSttDiagnosticSession = (sessionId: string) => ({
  recordOutput(text: string, eventSeq: number): void {
    const key = hashText(text);
    outputCorrelations.set(key, { sessionId, eventSeq });
    if (outputCorrelations.size > MAX_OUTPUT_CORRELATIONS) {
      const oldest = outputCorrelations.keys().next().value;
      if (oldest) {
        outputCorrelations.delete(oldest);
      }
    }
  },
});

export const resolveMacosSttDiagnosticCorrelation = (
  text: string
): MacosSttDiagnosticCorrelation | undefined =>
  outputCorrelations.get(hashText(text));
