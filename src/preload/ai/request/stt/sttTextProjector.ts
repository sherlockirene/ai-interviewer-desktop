import type { SttTextMode } from 'shared/stt/types';

/** 中文：Provider Service 声明的累计文本策略，不包含设置或业务状态。 */
export type SttTextNormalizationPolicy = Readonly<{
  /** 中文：partial 是否重复携带当前识别分段的完整文本。 */
  partialTextIsCumulative: boolean;
  /** 中文：final 是否重复携带之前已经交付的完整文本。 */
  finalTextIsCumulative: boolean;
}>;

/** 中文：进入公共文本投影边界的一条 Provider 事件。 */
export type SttTextProjectionInput = Readonly<{
  /** 中文：事件所属的临时或最终文本阶段。 */
  phase: 'partial' | 'final';
  /** 中文：Provider 已完成协议转换但可能仍保留累计语义的文本。 */
  text: string;
  /** 中文：上游已经明确给出的替换语义；不能再次套用累计规则。 */
  textMode?: SttTextMode;
  /** 中文：稳定识别分段编号；切换分段时清除累计基线。 */
  segmentId?: number;
}>;

/** 中文：交给业务事件桥的文本及其展示语义。 */
export type SttTextProjection = Readonly<{
  /** 中文：已经按 Service 策略投影后的文本。 */
  text: string;
  /** 中文：仅在业务需要替换当前临时快照时显式提供。 */
  textMode?: SttTextMode;
}>;

/** 中文：每个 STT 会话独立持有的文本投影器。 */
export type SttTextProjector = {
  /** 中文：将 Provider 文本事件投影为公共追加或替换语义。 */
  project: (input: SttTextProjectionInput) => SttTextProjection;
  /** 中文：在会话或识别分段边界清空累计基线。 */
  reset: () => void;
};

const getOverlapSuffixPrefix = (base: string, next: string): number => {
  const limit = Math.min(base.length, next.length);
  for (let size = limit; size > 0; size -= 1) {
    if (base.slice(-size) === next.slice(0, size)) {
      return size;
    }
  }
  return 0;
};

const projectCumulativeFinal = (
  /** 中文：Provider 当前返回的累计 final 文本。 */
  text: string,
  /** 中文：上一次已经交付的累计 final 文本。 */
  baseline: string
): string => {
  if (!baseline || text === baseline) {
    return text === baseline ? '' : text;
  }
  if (text.startsWith(baseline)) {
    return text.slice(baseline.length);
  }
  const overlap = getOverlapSuffixPrefix(baseline, text);
  if (overlap >= text.length) {
    return '';
  }
  if (overlap > 0) {
    return text.slice(overlap);
  }
  return text;
};

/** 创建只属于当前 STT 会话的公共文本投影器。 */
export const createSttTextProjector = (
  /** 中文：当前冻结 Service 声明的 partial/final 累计策略。 */
  policy: SttTextNormalizationPolicy
): SttTextProjector => {
  let lastPartialCumulative = '';
  let lastFinalCumulative = '';
  let activeSegmentId: number | null = null;

  const reset = () => {
    lastPartialCumulative = '';
    lastFinalCumulative = '';
    activeSegmentId = null;
  };

  return {
    project: input => {
      const trimmedText = input.text.trimEnd();
      if (
        input.segmentId !== undefined &&
        activeSegmentId !== null &&
        input.segmentId !== activeSegmentId
      ) {
        // 中文：新分段不能继承上一题的累计文本前缀。
        reset();
      }
      if (input.segmentId !== undefined) {
        activeSegmentId = input.segmentId;
      }

      if (input.textMode === 'replace') {
        // 中文：上游已经完成投影，公共层只转发替换快照。
        reset();
        activeSegmentId = input.segmentId ?? null;
        return { text: trimmedText, textMode: 'replace' };
      }

      if (input.phase === 'partial') {
        if (!policy.partialTextIsCumulative) {
          return { text: trimmedText };
        }
        if (
          lastPartialCumulative &&
          !trimmedText.startsWith(lastPartialCumulative)
        ) {
          // 中文：Provider 修订了累计快照，必须替换现有临时文本。
          lastPartialCumulative = trimmedText;
          return { text: trimmedText, textMode: 'replace' };
        }
        const delta = lastPartialCumulative
          ? trimmedText.slice(lastPartialCumulative.length)
          : trimmedText;
        lastPartialCumulative = trimmedText;
        return { text: delta };
      }

      if (!policy.finalTextIsCumulative) {
        // 中文：非累计 final 已经是当前分段可提交的完整文本。
        lastPartialCumulative = '';
        lastFinalCumulative = '';
        return { text: trimmedText };
      }

      if (lastPartialCumulative) {
        const partial = lastPartialCumulative;
        lastPartialCumulative = '';
        lastFinalCumulative = trimmedText;
        // 中文：final 结束当前临时分段，必须保留该分段的完整文本。
        return {
          text: partial.includes(trimmedText) ? partial : trimmedText,
        };
      }

      const text = projectCumulativeFinal(trimmedText, lastFinalCumulative);
      lastFinalCumulative = trimmedText;
      return { text };
    },
    reset,
  };
};
