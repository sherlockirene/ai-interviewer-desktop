// 面试者复盘单卡与本轮空态、错误态的统一生产展示组件。
import { createI18nTextProxy } from 'i18n/proxyText';
import { Sparkles, TriangleAlert, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  type ReviewRecoveryActionSet,
  ReviewRecoveryActions,
} from './ReviewRecoveryActions';
import {
  type ReviewCardHeaderContext,
  formatReviewCardHeaderContext,
} from './ReviewSectionHeader';

/** 中文：面试者复盘没有结果时的两种终态。 */
export type CandidateReviewStateKind = 'empty' | 'error';

/** 中文：当前状态属于单卡复盘还是本轮复盘。 */
export type CandidateReviewStateScope = 'card' | 'session';

/** 中文：面试者复盘空态和错误态的展示参数。 */
export interface CandidateReviewStateProps {
  /** 中文：复用同一空态的面试视角。 */
  perspective?: 'candidate' | 'interviewer';
  /** 中文：当前是尚未生成，还是本次生成失败。 */
  state: CandidateReviewStateKind;
  /** 中文：当前状态对应单卡复盘或本轮复盘。 */
  scope: CandidateReviewStateScope;
  /** 中文：复盘标题，用于没有题目上下文时的回退显示。 */
  title: string;
  /** 中文：当前问题的题号与标题，只有单卡状态使用。 */
  cardContext?: ReviewCardHeaderContext;
  /** 中文：沿用业务层已有的生成、重试或取消操作插槽。 */
  headerAction?: ReactNode;
  /** 中文：错误态的重试与返回空态动作；有旧结果时由外层提示使用。 */
  recoveryActions?: ReviewRecoveryActionSet;
  /** 中文：安全的用户可见错误详情，不包含 provider 原始响应正文。 */
  errorMessage?: string;
}

/** 中文：面试者复盘状态卡的范围、状态和保留提示文案。 */
const CANDIDATE_REVIEW_STATE_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.candidateState',
  {
    perspective: '面试者视角',
    scope: {
      card: {
        eyebrow: '单题复盘',
        emptyDetail:
          '先完成这道题的回答，再生成复盘。生成后会在这里显示重点、评分和改进建议。',
        emptyTitle: '还没有可展示的复盘',
        errorDetail:
          '这次请求没有返回可展示的复盘内容。可以检查模型连接后重试，原始回答不会被覆盖。',
        errorTitle: '这次没有生成可用复盘',
      },
      session: {
        eyebrow: '本轮复盘',
        emptyDetail:
          '完成本轮面试后生成整轮复盘。系统会汇总已完成的单题结果和整体表现。',
        emptyTitle: '还没有可展示的本轮复盘',
        errorDetail:
          '这次请求没有返回可展示的本轮复盘内容。已完成的单题结果会继续保留，可以重试本轮任务。',
        errorTitle: '这次没有生成可用的本轮复盘',
      },
    },
    state: {
      empty: {
        hint: '当前没有可提交的复盘结果',
        status: '等待生成',
      },
      error: {
        errorLabel: '请求详情',
        hint: '如果问题持续，建议切换更强的模型再试一次。',
        status: '生成失败',
      },
    },
    footer: '原始回答和题目内容会继续保留',
  }
);

const INTERVIEWER_EMPTY_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.interviewerEmpty',
  {
    perspective: '面试官视角',
    card: '单题评分',
    session: '整轮评分',
    title: '还没有可展示的评分',
    cardDetail: '完成这道题的回答后，可以生成评分并查看评价依据。',
    sessionDetail: '完成面试后，可以生成整轮评分，查看能力表现。',
    hint: '原始回答和题目内容会继续保留',
  }
);

/** 渲染面试者复盘单卡或本轮的空态、错误态。 */
export const CandidateReviewState = ({
  perspective = 'candidate',
  state,
  scope,
  title,
  cardContext,
  headerAction,
  recoveryActions,
  errorMessage,
}: CandidateReviewStateProps) => {
  const isError = state === 'error';
  const scopeText = CANDIDATE_REVIEW_STATE_TEXT.scope[scope];
  const copy = CANDIDATE_REVIEW_STATE_TEXT.state[state];
  const StateIcon = isError ? TriangleAlert : Sparkles;
  const context =
    scope === 'card'
      ? (formatReviewCardHeaderContext(cardContext) ?? title)
      : title;
  const action = recoveryActions ? (
    <ReviewRecoveryActions actions={recoveryActions} />
  ) : headerAction ? (
    <ReviewRecoveryActions actions={{ retry: headerAction }} />
  ) : null;

  return (
    <section
      className="min-w-0 overflow-hidden text-[var(--ui-text-primary)]"
      {...(perspective === 'interviewer'
        ? { 'data-interviewer-review-state': state }
        : { 'data-candidate-review-state': state })}
      data-candidate-review-scope={scope}
    >
      <header className="border-b border-[var(--ui-border)] px-5 py-4">
        <div className="flex items-center gap-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)]">
          <UserRound className="h-3.5 w-3.5 text-[var(--chart-3)]" />
          <span>
            {perspective === 'interviewer'
              ? INTERVIEWER_EMPTY_TEXT.perspective
              : CANDIDATE_REVIEW_STATE_TEXT.perspective}
          </span>
          <span aria-hidden="true" className="text-[var(--ui-text-subtle)]">
            ·
          </span>
          <span>
            {perspective === 'interviewer'
              ? scope === 'card'
                ? INTERVIEWER_EMPTY_TEXT.card
                : INTERVIEWER_EMPTY_TEXT.session
              : scopeText.eyebrow}
          </span>
          <span
            className={
              isError
                ? 'text-[var(--ui-status-error)]'
                : 'text-[var(--ui-text-subtle)]'
            }
          >
            {copy.status}
          </span>
        </div>
        <h2 className="mt-2 truncate text-base font-semibold text-[var(--ui-text-primary)]">
          {context}
        </h2>
      </header>

      <section className="border-b border-[var(--ui-border)] px-5 py-12">
        <div className="mx-auto flex max-w-xl flex-col items-center text-center">
          <div
            className={
              isError
                ? 'flex h-11 w-11 items-center justify-center rounded-full border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]'
                : 'flex h-11 w-11 items-center justify-center rounded-full border border-[var(--ui-series-3-border)] bg-[var(--ui-series-3-surface)] text-[var(--chart-3)]'
            }
          >
            <StateIcon aria-hidden="true" className="h-5 w-5" />
          </div>
          <h3 className="mt-5 text-base font-semibold text-[var(--ui-text-primary)]">
            {perspective === 'interviewer' && !isError
              ? INTERVIEWER_EMPTY_TEXT.title
              : isError
                ? scopeText.errorTitle
                : scopeText.emptyTitle}
          </h3>
          <p className="mt-2 max-w-md text-sm leading-6 text-[var(--ui-text-secondary)]">
            {perspective === 'interviewer' && !isError
              ? scope === 'card'
                ? INTERVIEWER_EMPTY_TEXT.cardDetail
                : INTERVIEWER_EMPTY_TEXT.sessionDetail
              : isError
                ? scopeText.errorDetail
                : scopeText.emptyDetail}
          </p>
          {isError && errorMessage?.trim() ? (
            <p
              className="mt-4 max-w-md text-xs leading-5 text-[var(--ui-status-error)]"
              data-candidate-review-error-message
            >
              <span>{CANDIDATE_REVIEW_STATE_TEXT.state.error.errorLabel}</span>
              <span aria-hidden="true">：</span>
              <span>{errorMessage}</span>
            </p>
          ) : null}
          {action ? <div className="mt-6">{action}</div> : null}
          <p className="mt-4 text-xs text-[var(--ui-text-subtle)]">
            {perspective === 'interviewer' && !isError
              ? INTERVIEWER_EMPTY_TEXT.hint
              : copy.hint}
          </p>
        </div>
      </section>

      <footer className="px-5 py-3 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
        {CANDIDATE_REVIEW_STATE_TEXT.footer}
      </footer>
    </section>
  );
};
