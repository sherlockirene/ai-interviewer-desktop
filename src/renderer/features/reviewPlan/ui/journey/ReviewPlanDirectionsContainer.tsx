// 整轮复盘到计划创建的真实业务联动容器。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import { mapSessionReviewToDirectionProposals } from 'renderer/application/domain/reviewPlan/reviewDirectionMapper';
import {
  createSessionReviewPlanDraft,
  setReviewPlanDraftCardSelected,
} from 'renderer/application/domain/reviewPlan/reviewPlanCreationDraft';
import { reviewPlanFacade } from 'renderer/application/runtime/bootstrap/reviewPlanFacade';
import {
  type ReviewPlanCreationDraft,
  type ReviewPlanGenerationJob,
  isReviewPlanGenerationActiveStatus,
} from 'shared/review-plan/types';
import type { ReviewDirectionSectionDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  PlanDestinationDialog,
  type PlanDestinationSelection,
} from '../directions/PlanDestinationDialog';
import { ReviewDirectionSection } from '../directions/ReviewDirectionSection';
import { ReviewPlanGenerationOverlay } from '../directions/ReviewPlanGenerationOverlay';

const TEXT = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.directionsContainer',
  {
    sourceLabel: '来自本轮复盘',
    provenanceLabel: '整轮复盘建议',
    provenanceExplanation: '方向直接来自本轮复盘的训练阶段和单卡证据。',
  }
);

const PLAN_STATUS_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.workspace.status',
  {
    active: '进行中',
    paused: '已暂停',
    viewable: '可加入',
  }
);

/** 整轮复盘方向入口参数。 */
export interface ReviewPlanDirectionsContainerProps {
  /** 当前复盘所属会话。 */ sessionId: string;
  /** 已完成并通过校验的整轮复盘。 */ review: CandidateSessionReviewReadyContract;
  /** 整轮复盘生成时间，用于稳定识别同一批方向。 */ generatedAt?: number;
}

/** 在整轮报告下方展示方向并完成真实计划创建。 */
export const ReviewPlanDirectionsContainer = ({
  sessionId,
  review,
  generatedAt = 0,
}: ReviewPlanDirectionsContainerProps) => {
  const navigate = useNavigate();
  const { t } = useTranslation('interview');
  const dimensionLabels = React.useMemo(
    () =>
      ({
        relevance: t('reviewInsights.dimensions.relevance'),
        reliability: t('reviewInsights.dimensions.reliability'),
        coverage: t('reviewInsights.dimensions.coverage'),
        substantiation: t('reviewInsights.dimensions.substantiation'),
        clarity: t('reviewInsights.dimensions.clarity'),
      }) satisfies Record<ReviewDimensionId, string>,
    [t]
  );
  const facade = reviewPlanFacade;
  const [draft, setDraft] = React.useState<ReviewPlanCreationDraft>();
  const [existingPlans, setExistingPlans] = React.useState<
    Array<{ id: string; title: string; statusLabel: string }>
  >([]);
  const [message, setMessage] = React.useState<string>();
  const [submitting, setSubmitting] = React.useState(false);
  const [failedJobId, setFailedJobId] = React.useState<string>();
  const [generationJob, setGenerationJob] =
    React.useState<ReviewPlanGenerationJob>();
  const [cancellingJobId, setCancellingJobId] = React.useState<string>();
  /** 取消后使上一轮 confirm 的迟到 finally/catch 不再覆盖下一轮界面。 */
  const confirmationRunRef = React.useRef(0);
  const fingerprint = `${sessionId}:${generatedAt}:${review.report.aggregate.includedCardIds.join(',')}`;
  const proposals = React.useMemo(
    () =>
      mapSessionReviewToDirectionProposals({
        sessionId,
        reviewFingerprint: fingerprint,
        review,
        createdAt: generatedAt,
        dimensionLabels,
        createId: index =>
          `review-direction:${sessionId}:${generatedAt}:${index}`,
      }),
    [dimensionLabels, fingerprint, generatedAt, review, sessionId]
  );

  React.useEffect(() => {
    let active = true;
    // Preload 缺失等同步边界错误也必须进入同一降级提示，不能击穿既有复盘页面。
    Promise.resolve()
      .then(() =>
        Promise.all(
          proposals.map(proposal => facade.saveStudyDirectionProposal(proposal))
        )
      )
      .then(async () => {
        const plans = await facade.listPlans();
        const bundles = await Promise.all(
          plans.map(plan => facade.getCurrentPlanBundle(plan.id))
        );
        if (!active) return;
        setExistingPlans(
          bundles.flatMap(bundle =>
            bundle
              ? [
                  {
                    id: bundle.plan.id,
                    title: bundle.version.title,
                    statusLabel:
                      bundle.plan.status === 'active'
                        ? PLAN_STATUS_LABEL.active
                        : bundle.plan.status === 'paused'
                          ? PLAN_STATUS_LABEL.paused
                          : PLAN_STATUS_LABEL.viewable,
                  },
                ]
              : []
          )
        );
      })
      .catch(
        () =>
          active &&
          setMessage(
            translateI18nText(
              'reviewPlan',
              'ui.legacy.directionsContainer.saveFailed',
              '复习方向暂时无法保存，请稍后重试。'
            )
          )
      );
    return () => {
      active = false;
    };
  }, [facade, proposals]);

  React.useEffect(() => {
    if (
      !generationJob?.id ||
      !isReviewPlanGenerationActiveStatus(generationJob.status)
    ) {
      return;
    }
    let active = true;
    let timerId: number | undefined;
    const generationJobId = generationJob.id;
    const refreshJob = async () => {
      // 下次读取在本次 IPC 结束后再排队，保证同一任务最多只有一个状态读取在途。
      let shouldContinuePolling = true;
      try {
        const latest = await facade.getGenerationJob(generationJobId);
        if (!active || !latest) return;
        if (latest.id === generationJobId) {
          shouldContinuePolling = isReviewPlanGenerationActiveStatus(
            latest.status
          );
          setGenerationJob(current => {
            if (!current || current.id !== generationJobId) return current;
            const sameMissingLabels =
              current.missingLabels.length === latest.missingLabels.length &&
              current.missingLabels.every(
                (label, index) => label === latest.missingLabels[index]
              );
            return current.status === latest.status && sameMissingLabels
              ? current
              : latest;
          });
        }
      } catch {
        // 读取瞬时失败不改变用户看到的任务状态，稍后串行重试。
      } finally {
        if (active && shouldContinuePolling) {
          timerId = window.setTimeout(() => void refreshJob(), 500);
        }
      }
    };
    timerId = window.setTimeout(() => void refreshJob(), 500);
    return () => {
      active = false;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [facade, generationJob?.id]);

  const model: ReviewDirectionSectionDisplayModel = {
    status: message ? 'error' : proposals.length > 0 ? 'ready' : 'empty',
    sourceLabel: TEXT.sourceLabel,
    directions: proposals.map(proposal => ({
      id: proposal.id,
      title: proposal.suggestion.title,
      reason: proposal.suggestion.reason,
      expectedOutcome: proposal.suggestion.expectedOutcome,
      focusDimensions: proposal.suggestion.focusDimensions,
      priority: proposal.suggestion.priority,
      relatedCardCount: proposal.relatedCardIds.length,
    })),
    existingPlans,
    provenance: {
      source: 'ai',
      label: TEXT.provenanceLabel,
      explanation: TEXT.provenanceExplanation,
    },
    statusMessage: message,
  };
  const selected = draft
    ? {
        id:
          draft.source.kind === 'ai_direction'
            ? draft.source.proposalId
            : 'manual-session',
        title: draft.direction.title,
        reason: draft.direction.reason,
        expectedOutcome: draft.direction.expectedOutcome,
        focusDimensions: draft.direction.focusDimensions,
        priority: draft.direction.priority,
        relatedCardCount: draft.selectedCardIds.length,
      }
    : undefined;

  const confirm = async (
    /** 用户选择的计划去向。 */ destination: PlanDestinationSelection
  ) => {
    if (!draft || submitting) return;
    const runId = ++confirmationRunRef.current;
    setSubmitting(true);
    setMessage(undefined);
    let jobId = failedJobId;
    let planId: string | undefined;
    try {
      const { getReviewPlanRuntime } = await import(
        'renderer/application/runtime/bootstrap/reviewPlanRuntime'
      );
      const runtime = getReviewPlanRuntime();
      const service = runtime.createService();
      const cardsById = new Map(
        draft.candidateCards.map(card => [card.cardId, card])
      );
      const handle = failedJobId
        ? await service.retryGenerationJob(failedJobId)
        : await service.startDirectionConfirmation({
            requestId: runtime.createConfirmationRequestId(),
            directionProposalId:
              draft.source.kind === 'ai_direction'
                ? draft.source.proposalId
                : undefined,
            direction: draft.direction,
            directionInputFingerprint: draft.source.reviewFingerprint,
            destination,
            cards: draft.selectedCardIds.flatMap(cardId => {
              const card = cardsById.get(cardId);
              return card
                ? [
                    {
                      cardId,
                      questionTitle: card.questionTitle,
                      reviewFocus: card.reviewFocus,
                      priority: card.priority,
                      baselineScore: card.totalScore,
                    },
                  ]
                : [];
            }),
            userOverrides: draft.userOverrides,
          });
      jobId = handle.jobId;
      planId = handle.planId;
      const persistedJob = await facade.getGenerationJob(handle.jobId);
      if (runId !== confirmationRunRef.current) return;
      if (persistedJob) setGenerationJob(persistedJob);
      await handle.completion;
      if (runId !== confirmationRunRef.current) return;
      setGenerationJob(undefined);
      setFailedJobId(undefined);
      setDraft(undefined);
      navigate(
        `/review?planId=${encodeURIComponent(handle.planId)}&jobId=${encodeURIComponent(handle.jobId)}`
      );
    } catch (error) {
      if (runId !== confirmationRunRef.current) return;
      setGenerationJob(undefined);
      if (
        error instanceof Error &&
        error.message === 'review_plan_generation_cancelled'
      ) {
        if (jobId) setFailedJobId(jobId);
        setMessage(
          translateI18nText(
            'reviewPlan',
            'ui.legacy.directionsContainer.cancelled',
            '生成已取消，当前草稿仍保留，可以调整后重试。'
          )
        );
        return;
      }
      if (planId && jobId) {
        navigate(
          `/review?planId=${encodeURIComponent(planId)}&jobId=${encodeURIComponent(jobId)}`
        );
        return;
      }
      if (jobId) setFailedJobId(jobId);
      setMessage(
        error instanceof Error &&
          error.message === 'review_plan_version_conflict'
          ? translateI18nText(
              'reviewPlan',
              'ui.legacy.directionsContainer.versionConflict',
              '目标计划已更新，请刷新后重新确认。'
            )
          : translateI18nText(
              'reviewPlan',
              'ui.legacy.directionsContainer.generationFailed',
              '完整计划生成失败，方向建议和已有计划均未丢失。'
            )
      );
    } finally {
      if (runId === confirmationRunRef.current) setSubmitting(false);
    }
  };

  return (
    <div className="mt-3" data-real-review-plan-directions>
      <ReviewDirectionSection
        model={model}
        onSelectDirection={directionId => {
          const proposal = proposals.find(item => item.id === directionId);
          if (!proposal) return;
          setFailedJobId(undefined);
          setMessage(undefined);
          setDraft(
            createSessionReviewPlanDraft({
              sessionId,
              reviewFingerprint: fingerprint,
              review,
              direction: {
                proposalId: proposal.id,
                title: proposal.suggestion.title,
                reason: proposal.suggestion.reason,
                expectedOutcome: proposal.suggestion.expectedOutcome,
                focusDimensions: proposal.suggestion.focusDimensions,
                priority: proposal.suggestion.priority,
                relatedCardIds: proposal.relatedCardIds,
              },
            })
          );
        }}
        onCreateManualPlan={() => {
          setFailedJobId(undefined);
          setMessage(undefined);
          setDraft(
            createSessionReviewPlanDraft({
              sessionId,
              reviewFingerprint: fingerprint,
              review,
            })
          );
        }}
      />
      {selected ? (
        <PlanDestinationDialog
          direction={selected}
          draft={draft}
          existingPlans={existingPlans}
          isOpen
          onCardSelectionChange={(cardId, cardSelected) =>
            setDraft(current =>
              current
                ? setReviewPlanDraftCardSelected(current, cardId, cardSelected)
                : current
            )
          }
          onUserOverridesChange={userOverrides =>
            setDraft(current =>
              current ? { ...current, userOverrides } : current
            )
          }
          onClose={() => {
            if (submitting) return;
            setFailedJobId(undefined);
            setMessage(undefined);
            setDraft(undefined);
          }}
          onConfirm={confirm}
        />
      ) : null}
      {generationJob ? (
        <ReviewPlanGenerationOverlay
          job={generationJob}
          isCancelling={cancellingJobId === generationJob.id}
          onCancel={async () => {
            if (cancellingJobId === generationJob.id) return;
            // 先让正在等待 completion 的 confirm 失去写回资格，再持久化取消。
            confirmationRunRef.current += 1;
            setCancellingJobId(generationJob.id);
            try {
              const { getReviewPlanRuntime } = await import(
                'renderer/application/runtime/bootstrap/reviewPlanRuntime'
              );
              const runtime = getReviewPlanRuntime();
              await runtime
                .createService()
                .cancelGenerationJob(generationJob.id);
              setGenerationJob(undefined);
              setSubmitting(false);
              setFailedJobId(generationJob.id);
              setMessage(
                translateI18nText(
                  'reviewPlan',
                  'ui.legacy.directionsContainer.cancelled',
                  '生成已取消，当前草稿仍保留，可以调整后重试。'
                )
              );
            } catch {
              setMessage(
                translateI18nText(
                  'reviewPlan',
                  'ui.legacy.directionsContainer.cancelFailed',
                  '生成暂时无法取消，请稍后重试。'
                )
              );
            } finally {
              setCancellingJobId(undefined);
            }
          }}
        />
      ) : null}
    </div>
  );
};
