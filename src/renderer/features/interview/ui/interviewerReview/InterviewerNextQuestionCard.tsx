import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
// 面试官下一题草稿的高优先级纯展示组件。
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import type { NextQuestionDraftQuality } from 'renderer/application/domain/replay/interviewerReview/nextQuestionDraftQuality';

/** 下一题参考答案的紧凑展示结构。 */
export interface InterviewerNextQuestionReferenceAnswer {
  /** 参考答案的核心结论。 */
  summary: string;
  /** 用于判分与追问的关键要点。 */
  keyPoints: string[];
  /** 对评分边界和优质回答的简短说明。 */
  explanation: string;
}

/** 可直接供面试官决策的下一题草稿。 */
export interface InterviewerNextQuestionDraftContent {
  /** 下一题题干。 */
  questionText: string;
  /** 当前节点提问该题的原因。 */
  rationale: string;
  /** 面试官应观察的 1–3 个判分重点。 */
  evaluationFocus: string[];
  /** 建卡所需的稳定难度。 */
  difficulty: 'basic' | 'intermediate' | 'advanced';
  /** 用于评分和追问的参考答案。 */
  referenceAnswer: InterviewerNextQuestionReferenceAnswer;
}

/** 下一题草稿的纯视觉状态。 */
export type InterviewerNextQuestionVisualStatus =
  | 'generating'
  | 'ready'
  | 'confirmed'
  | 'error';

/** InterviewerNextQuestionCard 的展示参数。 */
export interface InterviewerNextQuestionCardProps {
  /** 向用户展示的区域标题。 */
  title: string;
  /** generating、ready 或 error 的纯视觉状态。 */
  status: InterviewerNextQuestionVisualStatus;
  /** ready 状态下的完整下一题草稿。 */
  draft?: InterviewerNextQuestionDraftContent;
  /** 换题、确认、取消或重试等既有操作插槽。 */
  actions?: ReactNode;
  /** error 状态下的安全错误提示。 */
  errorMessage?: string;
  /** 客户端对结构和明显信息量的透明判定，不代表答案正确性。 */
  quality?: NextQuestionDraftQuality;
}

const NEXT_QUESTION_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.sessionReport.nextQuestionCard',
  {
    status: {
      ready: '待确认',
      confirmed: '下一题已生成',
      generating: '正在生成下一题草稿',
      error: '下一题生成失败',
    },
    difficulty: {
      label: '难度',
      advanced: '高级',
      basic: '基础',
      intermediate: '中级',
    },
    section: {
      rationale: '为什么现在问',
      evaluationFocus: '考察重点',
      referenceAnswer: '参考答案',
      referenceSummary: '参考答案摘要',
      referenceKeyPoints: '参考答案要点',
      referenceExplanation: '参考答案解释',
    },
    quality: {
      brief: '内容较简略',
      complete: '结构完整',
      missing: '关键内容缺失',
      summaryTooBrief: '摘要明显过短',
      keyPointCount: '仅包含 {{count}} 个参考答案要点',
      explanationTooBrief: '解释明显过短',
      explanationRepeatsSummary: '解释与摘要重复',
      advice: '可直接确认，也可追问或换题补充。',
    },
  }
);

const buildQualityIssueMessages = (
  /** 草稿质量问题。 */ quality: NextQuestionDraftQuality | undefined,
  /** 用于解释要点数量的当前草稿。 */ draft: InterviewerNextQuestionDraftContent
): string[] => {
  if (!quality || quality.level !== 'brief') return [];
  const messages: string[] = [];
  if (quality.issues.includes('summary_too_brief')) {
    messages.push(NEXT_QUESTION_TEXT.quality.summaryTooBrief);
  }
  if (quality.issues.includes('too_few_key_points')) {
    messages.push(
      translateI18nText(
        'interview',
        'reviewInsights.sessionReport.nextQuestionCard.quality.keyPointCount',
        '仅包含 {{count}} 个参考答案要点',
        { count: draft.referenceAnswer.keyPoints.length }
      )
    );
  }
  if (quality.issues.includes('explanation_too_brief')) {
    messages.push(NEXT_QUESTION_TEXT.quality.explanationTooBrief);
  }
  if (quality.issues.includes('explanation_repeats_summary')) {
    messages.push(NEXT_QUESTION_TEXT.quality.explanationRepeatsSummary);
  }
  return messages;
};

/** 独立展示下一题草稿，并保持其位于评分详情之前。 */
export const InterviewerNextQuestionCard = ({
  title,
  status,
  draft,
  actions,
  errorMessage,
  quality,
}: InterviewerNextQuestionCardProps) => (
  <section
    className="min-w-0 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-4 sm:p-5"
    data-interviewer-next-question
    data-interviewer-next-question-workbench
  >
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
          {title}
        </h4>
        {status === 'generating' ? (
          <div
            className="mt-2 space-y-1.5"
            data-next-question-status="generating"
          >
            <p className="text-xs text-[var(--ui-status-info)]">
              {NEXT_QUESTION_TEXT.status.generating}
            </p>
            <div className="h-3 w-52 max-w-full rounded bg-[var(--ui-surface-base)] motion-safe:animate-pulse" />
          </div>
        ) : status === 'error' ? (
          <p
            className="mt-2 text-xs text-[var(--ui-status-error)]"
            data-next-question-status="error"
          >
            {errorMessage ?? NEXT_QUESTION_TEXT.status.error}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div
          className="flex shrink-0 flex-wrap items-center justify-end gap-2"
          data-next-question-actions
        >
          {actions}
        </div>
      ) : null}
    </header>
    {status === 'ready' || status === 'confirmed' ? (
      draft ? (
        <div
          className="mt-5 flex min-w-0 flex-col gap-4"
          data-next-question-status={status}
        >
          <section className="min-w-0" data-next-question-main>
            <h5
              className="select-text break-words text-2xl font-semibold leading-8 tracking-tight text-[var(--ui-text-primary)] sm:text-3xl sm:leading-10"
              data-next-question-primary
            >
              {draft.questionText}
            </h5>
            <div
              className="mt-4 flex flex-wrap items-center gap-2"
              data-next-question-tags
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[length:var(--ui-font-size-10px)] font-medium ${status === 'confirmed' ? 'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]' : 'bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]'}`}
                data-next-question-state={status}
              >
                {NEXT_QUESTION_TEXT.status[status]}
              </span>
              {quality ? (
                <span
                  className="rounded-full bg-[var(--ui-surface-base)] px-2 py-0.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
                  data-next-question-quality={quality.level}
                >
                  {NEXT_QUESTION_TEXT.quality[quality.level]}
                </span>
              ) : null}
              <span
                aria-label={`${NEXT_QUESTION_TEXT.difficulty.label}: ${NEXT_QUESTION_TEXT.difficulty[draft.difficulty]}`}
                className="rounded-full bg-[var(--ui-surface-base)] px-2 py-0.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
                data-next-question-difficulty={draft.difficulty}
              >
                {NEXT_QUESTION_TEXT.difficulty[draft.difficulty]}
              </span>
            </div>
          </section>
          {quality?.level === 'brief' ? (
            <output
              className="flex flex-wrap items-baseline gap-x-1.5 text-xs leading-5"
              data-next-question-quality-warning
            >
              <span className="font-medium text-[var(--ui-status-warning)]">
                {buildQualityIssueMessages(quality, draft).join(' · ')}
              </span>
              <span aria-hidden="true" className="text-[var(--ui-text-subtle)]">
                ·
              </span>
              <span className="text-[var(--ui-text-secondary)]">
                {NEXT_QUESTION_TEXT.quality.advice}
              </span>
            </output>
          ) : null}
          <div className="grid min-w-0 gap-3" data-next-question-meta>
            <section
              className="min-w-0"
              data-next-question-explanatory-card="rationale"
            >
              <h5 className="text-xs font-medium text-[var(--ui-text-secondary)]">
                {NEXT_QUESTION_TEXT.section.rationale}
              </h5>
              <p className="mt-1 select-text text-sm leading-5 text-[var(--ui-text-secondary)]">
                {draft.rationale}
              </p>
            </section>
            <section
              className="min-w-0"
              data-next-question-explanatory-card="evaluation-focus"
            >
              <h5 className="text-xs font-medium text-[var(--ui-text-secondary)]">
                {NEXT_QUESTION_TEXT.section.evaluationFocus}
              </h5>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-sm leading-5 text-[var(--ui-text-secondary)]">
                {draft.evaluationFocus.map(point => (
                  <li className="select-text" key={point}>
                    {point}
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <details className="group min-w-0" data-next-question-reference>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium text-[var(--ui-text-secondary)] outline-none transition-colors hover:text-[var(--ui-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--ui-status-info)] [&::-webkit-details-marker]:hidden">
              <span>{NEXT_QUESTION_TEXT.section.referenceAnswer}</span>
              <ChevronDown
                aria-hidden="true"
                className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <div
              className="mt-3 grid min-w-0 gap-3 text-xs leading-5 md:grid-cols-3"
              data-next-question-reference-cards
            >
              <section
                className="min-w-0"
                data-next-question-reference-card="summary"
              >
                <h6 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
                  {NEXT_QUESTION_TEXT.section.referenceSummary}
                </h6>
                <p className="mt-1 select-text text-[var(--ui-text-primary)]">
                  {draft.referenceAnswer.summary}
                </p>
              </section>
              <section
                className="min-w-0"
                data-next-question-reference-card="key-points"
              >
                <h6 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
                  {NEXT_QUESTION_TEXT.section.referenceKeyPoints}
                </h6>
                <ul className="mt-1 space-y-1 text-[var(--ui-text-primary)]">
                  {draft.referenceAnswer.keyPoints.map(point => (
                    <li
                      className="select-text"
                      data-next-question-key-point
                      key={point}
                    >
                      {point}
                    </li>
                  ))}
                </ul>
              </section>
              <section
                className="min-w-0"
                data-next-question-reference-card="explanation"
              >
                <h6 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
                  {NEXT_QUESTION_TEXT.section.referenceExplanation}
                </h6>
                <p className="mt-1 select-text text-[var(--ui-text-primary)]">
                  {draft.referenceAnswer.explanation}
                </p>
              </section>
            </div>
          </details>
        </div>
      ) : null
    ) : null}
  </section>
);
