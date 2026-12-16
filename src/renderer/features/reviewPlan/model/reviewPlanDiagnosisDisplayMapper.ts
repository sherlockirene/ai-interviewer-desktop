import { createI18nTextProxy } from 'i18n/proxyText';
// 把逐卡诊断映射为紧凑、可核对的总览诊断，不改变持久化真相源。
import type {
  PracticeAttempt,
  ReviewPlanAiDiagnosisResult,
  ReviewPlanDiagnosis,
  ReviewPlanDiagnosisKind,
  ReviewPlanDiagnosisTaskInput,
} from 'shared/review-plan/types';
import type { ReviewPlanDiagnosisDisplayModel } from './reviewPlanDisplayModels';
import { reviewPlanModelText } from './reviewPlanModelText';
import {
  formatReviewPlanDeterministicDiagnosis,
  type DeterministicDiagnosisKind,
} from './reviewPlanDeterministicDiagnosisText';

const RATING_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.diagnosis.rating',
  {
    again: '重来',
    hard: '困难',
    good: '掌握',
    easy: '轻松',
  }
);

/** 诊断展示映射所需的真实练习和卡片标题。 */
export interface MapReviewPlanDiagnosesInput {
  /** 评估服务持久化的逐条诊断。 */
  diagnoses: ReviewPlanDiagnosis[];
  /** 当前计划内按时间升序排列的真实练习。 */
  attempts?: PracticeAttempt[];
  /** 卡片真相源中的当前问题标题，供无快照时回退。 */
  cardTitles?: Readonly<Record<string, string>>;
  /** 已通过公共解析和引用校验的 AI 诊断。 */
  aiResult?: ReviewPlanAiDiagnosisResult;
  /** 实际发送给模型的证据覆盖。 */
  aiInputCompleteness?: ReviewPlanDiagnosisTaskInput['inputCompleteness'];
  /** C1、C2 等短编号对应的当前不可变计划卡片顺序。 */
  planCardIds?: string[];
}

/** 兼容旧持久化记录，但新诊断应显式写入 kind。 */
const resolveDiagnosisKind = (
  /** 一条持久化诊断。 */ diagnosis: ReviewPlanDiagnosis
): ReviewPlanDiagnosisKind | undefined => {
  if (diagnosis.kind) return diagnosis.kind;
  if (diagnosis.id.startsWith('repeated-difficulty:'))
    return 'repeated_difficulty';
  if (diagnosis.id === 'progress-checkpoint') return 'progress_checkpoint';
  if (diagnosis.id === 'ai-coverage-gap') return 'ai_coverage_gap';
  if (diagnosis.id === 'ai-score-decline') return 'ai_score_decline';
  if (diagnosis.id === 'plan-overdue') return 'plan_overdue';
  if (diagnosis.id === 'queue-overload') return 'queue_overload';
  if (diagnosis.id.startsWith('stage-stagnation:')) return 'stage_stagnation';
  return undefined;
};

const isDeterministicDiagnosisKind = (
  kind: ReviewPlanDiagnosisKind
): kind is DeterministicDiagnosisKind =>
  kind === 'ai_coverage_gap' ||
  kind === 'ai_score_decline' ||
  kind === 'plan_overdue' ||
  kind === 'progress_checkpoint' ||
  kind === 'queue_overload' ||
  kind === 'stage_stagnation';

const mapPlainDiagnosis = (
  /** 不需要聚合的一条持久化诊断。 */ diagnosis: ReviewPlanDiagnosis
): ReviewPlanDiagnosisDisplayModel => {
  const kind = resolveDiagnosisKind(diagnosis);
  const localized = kind && isDeterministicDiagnosisKind(kind)
    ? formatReviewPlanDeterministicDiagnosis(diagnosis, kind)
    : undefined;
  return {
    id: diagnosis.id,
    title: localized?.title ?? diagnosis.title,
    detail: localized?.detail ?? diagnosis.detail,
    tone: diagnosis.tone,
    provenance: diagnosis.source,
  };
};

const CONFIDENCE_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.diagnosis.confidence',
  {
    high: '高置信度',
    medium: '中置信度',
    low: '低置信度',
  }
);

/** 将 AI 短卡片编号恢复为当前不可变版本中的可下钻卡片。 */
const mapAiEvidenceCards = (
  /** AI 返回且已经通过白名单校验的短编号。 */ refs: string[],
  /** 当前版本稳定卡片顺序。 */ cardIds: string[],
  /** 卡片可见标题。 */ cardTitles?: Readonly<Record<string, string>>
) =>
  [...new Set(refs)].flatMap(ref => {
    const matched = /^C([1-9]\d*)$/.exec(ref);
    const cardId = matched ? cardIds[Number(matched[1]) - 1] : undefined;
    return cardId
      ? [
          {
            cardId,
            title:
              cardTitles?.[cardId] ??
              reviewPlanModelText('diagnosis.missingCardTitle', '题目内容暂缺'),
            ratingPathLabel: reviewPlanModelText(
              'diagnosis.aiEvidence',
              'AI 引用证据'
            ),
          },
        ]
      : [];
  });

/** 用绝对计数表达输入覆盖，避免把不精确启发式伪装成精确质量分。 */
const formatAiCompleteness = (
  /** 快照实际选择数量。 */
  completeness: ReviewPlanDiagnosisTaskInput['inputCompleteness'] | undefined,
  /** 程序根据触发器计算的 AI 洞察覆盖度。 */
  coverage: ReviewPlanAiDiagnosisResult['coverage'],
  /** AI 输出是否只有部分字段可用。 */ partial: boolean
) => {
  const output = partial
    ? reviewPlanModelText('diagnosis.partialOutput', '输出部分可用')
    : reviewPlanModelText('diagnosis.completeOutput', '输出结构完整');
  const coverageText = coverage
    ? reviewPlanModelText(
        'diagnosis.coverage',
        '诊断覆盖 {{covered}}/{{required}} 个信号',
        {
          covered: coverage.coveredTriggerCodes.length,
          required: coverage.requiredTriggerCodes.length,
        }
      )
    : '';
  if (!completeness) return [coverageText, output].filter(Boolean).join(' · ');
  const inputText = reviewPlanModelText(
    'diagnosis.inputCoverage',
    '输入覆盖 {{includedCards}}/{{availableCards}} 张卡、{{includedAttempts}}/{{availableAttempts}} 次练习',
    {
      includedCards: completeness.includedCardCount,
      availableCards: completeness.availableCardCount,
      includedAttempts: completeness.includedAttemptCount,
      availableAttempts: completeness.availableAttemptCount,
    }
  );
  const selectionText =
    completeness.selectionReason === 'priority_sampling'
      ? reviewPlanModelText(
          'diagnosis.selectionPriority',
          '历史练习按优先级抽样'
        )
      : completeness.selectionReason === 'budget'
        ? reviewPlanModelText('diagnosis.selectionBudget', '受输入预算限制')
        : completeness.selectionReason === 'budget_and_priority'
          ? reviewPlanModelText(
              'diagnosis.selectionBoth',
              '按优先级抽样且受输入预算限制'
            )
          : '';
  return [inputText, selectionText, coverageText, output]
    .filter(Boolean)
    .join(reviewPlanModelText('diagnosis.separator', ' · '));
};

/** 将 AI 洞察映射为和确定性诊断并列、但来源明确的展示项。 */
const mapAiDiagnoses = (
  /** AI 结果和本地证据映射所需字段。 */ input: MapReviewPlanDiagnosesInput
): ReviewPlanDiagnosisDisplayModel[] => {
  const proposal = input.aiResult?.proposal;
  if (!proposal) return [];
  return proposal.insights.map((insight, index) => {
    const action = proposal.actionIntents.find(intent =>
      intent.targetRefs.some(ref => insight.evidenceRefs.includes(ref))
    );
    return {
      id: `ai-insight:${index + 1}`,
      title: insight.title,
      detail: insight.detail,
      tone: insight.tone,
      provenance: 'ai',
      confidenceLabel: `${CONFIDENCE_LABEL[proposal.confidence.level]} · ${proposal.confidence.reason}`,
      completenessLabel: formatAiCompleteness(
        input.aiInputCompleteness,
        input.aiResult?.coverage,
        input.aiResult?.status === 'partial'
      ),
      ...(action ? { suggestedAction: action.summary } : {}),
      relatedCards: mapAiEvidenceCards(
        insight.evidenceRefs,
        input.planCardIds ?? [],
        input.cardTitles
      ),
    };
  });
};

/** 从诊断证据中提取唯一原子卡片。 */
const getEvidenceCardId = (
  /** 一条逐卡诊断。 */ diagnosis: ReviewPlanDiagnosis
): string | undefined =>
  diagnosis.evidence.find(evidence => evidence.kind === 'card')?.cardId;

/** 根据证据引用恢复题目标题和最近自评轨迹。 */
const mapRelatedCard = (
  /** 一条连续困难逐卡诊断。 */ diagnosis: ReviewPlanDiagnosis,
  /** 可供恢复证据的真实练习。 */ attempts: PracticeAttempt[],
  /** 无练习快照时使用的卡片标题。 */ cardTitles?: Readonly<
    Record<string, string>
  >
) => {
  const cardId = getEvidenceCardId(diagnosis);
  if (!cardId) return undefined;
  const evidenceAttemptIds = new Set(
    diagnosis.evidence.flatMap(evidence =>
      evidence.kind === 'practice_attempt' ? [evidence.attemptId] : []
    )
  );
  const evidenceAttempts = attempts
    .filter(
      attempt => attempt.cardId === cardId && evidenceAttemptIds.has(attempt.id)
    )
    .sort(
      (left, right) =>
        (left.completedAt ?? left.startedAt) -
        (right.completedAt ?? right.startedAt)
    );
  const latest = evidenceAttempts.at(-1);
  return {
    cardId,
    title:
      latest?.cardSnapshot.questionText ??
      cardTitles?.[cardId] ??
      reviewPlanModelText('diagnosis.missingCardTitle', '题目内容暂缺'),
    ratingPathLabel:
      evidenceAttempts
        .flatMap(attempt =>
          attempt.selfRating ? [RATING_LABEL[attempt.selfRating]] : []
        )
        .join(reviewPlanModelText('diagnosis.ratingArrow', ' → ')) ||
      reviewPlanModelText('diagnosis.missingRatingPath', '自评轨迹暂缺'),
  };
};

/** 按稳定类别聚合总览诊断，同时保留可下钻的逐卡证据。 */
export const mapReviewPlanDiagnosesToDisplay = (
  /** 诊断、练习与标题真相源。 */ input: MapReviewPlanDiagnosesInput
): ReviewPlanDiagnosisDisplayModel[] => {
  const repeated = input.diagnoses.filter(
    diagnosis => resolveDiagnosisKind(diagnosis) === 'repeated_difficulty'
  );
  const repeatedIds = new Set(repeated.map(diagnosis => diagnosis.id));
  const result = input.diagnoses
    .filter(diagnosis => !repeatedIds.has(diagnosis.id))
    .map(mapPlainDiagnosis);
  if (repeated.length === 0) return [...result, ...mapAiDiagnoses(input)];

  const relatedCards = repeated.flatMap(diagnosis => {
    const card = mapRelatedCard(
      diagnosis,
      input.attempts ?? [],
      input.cardTitles
    );
    return card ? [card] : [];
  });
  const first = repeated[0];
  const title = reviewPlanModelText(
    'diagnosis.repeatedTitle',
    '{{count}} 张卡连续复习仍然吃力',
    { count: relatedCards.length }
  );
  const grouped: ReviewPlanDiagnosisDisplayModel = {
    id: 'repeated-difficulty',
    title,
    detail: reviewPlanModelText(
      'diagnosis.repeatedDetail',
      '这些卡最近两次正式复习都选择了“重来”或“困难”，建议先回到证据和表达结构再继续巩固。'
    ),
    tone: first?.tone ?? 'focus',
    provenance: first?.source ?? 'aggregate',
    relatedCards,
  };
  const firstRepeatedIndex = input.diagnoses.findIndex(diagnosis =>
    repeatedIds.has(diagnosis.id)
  );
  result.splice(firstRepeatedIndex, 0, grouped);
  return [...result, ...mapAiDiagnoses(input)];
};
