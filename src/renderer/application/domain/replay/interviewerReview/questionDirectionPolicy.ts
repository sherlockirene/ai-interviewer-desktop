// 面试官和模拟面试共用的出题方向规则；不依赖 UI、模型或存储。

/** 单题评价提供的方向和可核验依据。 */
export interface QuestionDirectionEvidence {
  /** 评价提出的方向；无法判断时为 unknown。 */
  suggestion: 'follow_up' | 'change_topic' | 'unknown';
  /** 建议的简短依据。 */
  reason?: string;
  /** 追问需要核实的具体考点。 */
  target?: string;
  /** 是否明确属于岗位关键考点。 */
  essential?: boolean;
  /** 候选人不会时可以核实的更基础考点。 */
  basicTarget?: string;
}

/** 共用方向决策所需事实。 */
export interface QuestionDirectionInput {
  /** 候选人实际回答，不接受参考答案代替。 */
  answer: string;
  /** 来源明确的单题评分或复盘证据。 */
  evidence: QuestionDirectionEvidence;
  /** 当前话题已连续追问次数；未知时省略。 */
  consecutiveFollowUps?: number;
  /** 单话题连续追问上限；缺省为两次。 */
  followUpLimit?: number;
}

/** 从持久化题卡读取连续追问次数；旧的派生题缺乏信息时保持未知。 */
export function readConsecutiveFollowUps(
  /** 来源题卡 metadata。 */ metadata: Record<string, unknown> | undefined
): number | undefined {
  const value = metadata?.questionStrategy;
  if (value && typeof value === 'object') {
    const count = (value as { consecutiveFollowUps?: unknown }).consecutiveFollowUps;
    if (typeof count === 'number' && Number.isInteger(count) && count >= 0) return count;
    return undefined;
  }
  return metadata?.sourceCardId ? undefined : 0;
}

/** 不确定时不构造伪造的建议。 */
export type QuestionDirectionDecision =
  | {
      /** 状态。 */ status: 'unavailable' /** 不可决策原因。 */;
      reason: 'answer_required' | 'insufficient_evidence';
    }
  | {
      /** 状态。 */ status: 'ready' /** 下一题方向。 */;
      direction: 'follow_up' | 'change_topic' /** 可追溯的规则或评价依据。 */;
      reason: string /** 本次追问目标。 */;
      target?: string;
    };

/** 依据真实回答、评价和连续追问上限决定方向。 */
export function decideQuestionDirection(
  /** 当前题事实与已验证的评价证据。 */ input: QuestionDirectionInput
): QuestionDirectionDecision {
  const answer = input.answer.trim();
  if (!answer) return { status: 'unavailable', reason: 'answer_required' };
  const limit = input.followUpLimit ?? 2;
  if (
    input.consecutiveFollowUps !== undefined &&
    input.consecutiveFollowUps >= limit
  ) {
    return {
      status: 'ready',
      direction: 'change_topic',
      reason: 'follow_up_limit',
    };
  }
  const explicitlyUnsure =
    /^(?:这题|这个问题)?(?:我)?(?:不会|不清楚|不知道|答不上来)[。！!？?\s]*$/u.test(
      answer
    );
  if (explicitlyUnsure) {
    if (
      input.evidence.essential &&
      input.evidence.basicTarget?.trim() &&
      input.consecutiveFollowUps === 0
    ) {
      return {
        status: 'ready',
        direction: 'follow_up',
        reason: 'essential_basic_probe',
        target: input.evidence.basicTarget.trim(),
      };
    }
    return {
      status: 'ready',
      direction: 'change_topic',
      reason: 'candidate_unsure',
    };
  }
  const reason = input.evidence.reason?.trim();
  if (!reason || input.evidence.suggestion === 'unknown') {
    return { status: 'unavailable', reason: 'insufficient_evidence' };
  }
  if (input.evidence.suggestion === 'change_topic') {
    return { status: 'ready', direction: 'change_topic', reason };
  }
  const target = input.evidence.target?.trim();
  if (!target)
    return { status: 'unavailable', reason: 'insufficient_evidence' };
  return { status: 'ready', direction: 'follow_up', reason, target };
}

/** 将面试官评分转为方向证据，不把分数当作自动追问阈值。 */
export function interviewerDirectionEvidence(
  /** 已成功保存的单题面试官评分。 */ assessment: import(
    './types'
  ).InterviewerAssessmentResult
): QuestionDirectionEvidence {
  const decision = assessment.suggestedDecision;
  const reason =
    assessment.decisionRationale?.trim() || assessment.summary?.trim();
  if (!reason) return { suggestion: 'unknown' };
  if (decision === 'pass' || decision === 'change_topic') {
    return { suggestion: 'change_topic', reason };
  }
  const dimensions = Object.values(assessment.dimensions ?? {});
  const target =
    assessment.followUpAdvice?.find(value => value.trim()) ||
    dimensions
      .map(value => value?.detail?.followUpProbe?.trim())
      .find(Boolean) ||
    dimensions.map(value => value?.detail?.concern?.trim()).find(Boolean);
  return target
    ? { suggestion: 'follow_up', reason, target }
    : { suggestion: 'unknown' };
}

/** 将面试者单题复盘中的明确缺口转为方向证据。 */
export function candidateDirectionEvidence(
  /** 已成功保存的单题面试者复盘。 */ review: import(
    '../review/types'
  ).CardReviewResult
): QuestionDirectionEvidence {
  const dimensionGap = Object.values(review.dimensions ?? {})
    .map(value => value?.detail?.gap?.trim())
    .find(Boolean);
  if (dimensionGap) {
    return { suggestion: 'follow_up', reason: dimensionGap, target: dimensionGap };
  }
  const assessment = review.candidateAssessment;
  if (!assessment || assessment.correctness === 'unknown')
    return { suggestion: 'unknown' };
  const gap = assessment.gapAnalysis?.trim();
  if (gap) return { suggestion: 'follow_up', reason: gap, target: gap };
  const summary =
    review.overall?.summary?.trim() ||
    assessment.strengths?.find(value => value.trim());
  return assessment.correctness === 'correct' && summary
    ? { suggestion: 'change_topic', reason: summary }
    : { suggestion: 'unknown' };
}
