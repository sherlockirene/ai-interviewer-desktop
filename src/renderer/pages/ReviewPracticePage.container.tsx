// 独立专注复习页的会话恢复、草稿退出与稳定队列推进编排。
import * as React from 'react';
import './ReviewPracticeQuestionFirst.css';
import { useNavigate, useParams } from 'react-router-dom';
import { runNotificationNavigation } from 'renderer/application/domain/notification/core/notificationNavigation';
import { openNotificationSession } from 'renderer/application/domain/notification/core/notificationSessionNavigation';
import { resolveWebPurchaseUrl } from 'renderer/application/domain/notification/mappings/shared/notificationActionUrls';
import { requiresAiReviewForStage } from 'renderer/application/domain/reviewPlan/reviewPlanAiReviewRequirement';
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import {
  NotificationHistoryControl,
  useNotificationState,
} from 'renderer/features/interview';
import {
  ReviewPracticePageShell,
  ReviewPracticePageState,
  ReviewPracticeSessionContainer,
  type ReviewPracticeSessionLifecycle,
  reviewPlanModelText,
} from 'renderer/features/reviewPlan';
import {
  getReviewPlanExamCardFacts,
  settleAndSaveReviewPlanExam,
} from 'renderer/features/reviewPlan/reviewPlanExamSettlement';
import type {
  PracticeAttempt,
  ReviewPlanVersionBundle,
  ReviewPracticeSession,
} from 'shared/review-plan/types';

/** 判断本次推进是否刚完成冻结队列中的全部建议今日卡。 */
const completedRecommendationSubset = (
  /** 推进前的会话快照。 */
  previous: ReviewPracticeSession,
  /** 推进后的会话快照。 */
  next: ReviewPracticeSession
): boolean => {
  if (!previous.queueItems.some(item => item.recommendation?.kind === 'today'))
    return false;
  return !next.queueItems.some(
    (item, index) =>
      index >= next.currentIndex &&
      (item.recommendation?.kind === 'today' ||
        item.practiceMode === 'reinforcement')
  );
};

/** 独立专注复习页的真实业务容器。 */
export const ReviewPracticePageContainer = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const notifications = useNotificationState();
  const runtime = React.useMemo(() => getReviewPlanRuntime(), []);
  const facade = runtime.facade;
  const sessionService = React.useMemo(
    () => runtime.createPracticeSessionService(),
    [runtime]
  );
  const [session, setSession] = React.useState<ReviewPracticeSession>();
  const sessionRef = React.useRef<ReviewPracticeSession | undefined>(undefined);
  const [bundle, setBundle] = React.useState<ReviewPlanVersionBundle>();
  const [loadState, setLoadState] = React.useState<
    'restoring' | 'ready' | 'unrecoverable'
  >('restoring');
  const [returnState, setReturnState] = React.useState<
    'idle' | 'saving' | 'failed'
  >('idle');
  const [advanceFailure, setAdvanceFailure] = React.useState<{
    cardId: string;
    completedAttempt: PracticeAttempt;
  }>();
  const lifecycleRef = React.useRef<ReviewPracticeSessionLifecycle | null>(
    null
  );

  const applySession = React.useCallback(
    (/** 最新持久化会话。 */ value: ReviewPracticeSession) => {
      sessionRef.current = value;
      setSession(value);
    },
    []
  );

  React.useEffect(() => {
    let active = true;
    setLoadState('restoring');
    void (async () => {
      if (!sessionId) throw new Error('review_practice_session_missing');
      const restored = await sessionService.load(sessionId);
      if (!restored || restored.status !== 'active')
        throw new Error('review_practice_session_unrecoverable');
      const nextBundle = await facade.getCurrentPlanBundle(restored.planId);
      if (
        !nextBundle ||
        nextBundle.version.id !== restored.planVersionId ||
        nextBundle.plan.status === 'archived' ||
        !restored.queueItems[restored.currentIndex]
      ) {
        throw new Error('review_practice_session_unrecoverable');
      }
      if (!active) return;
      applySession(restored);
      setBundle(nextBundle);
      setLoadState('ready');
    })().catch(() => {
      if (active) setLoadState('unrecoverable');
    });
    return () => {
      active = false;
    };
  }, [applySession, facade, sessionId, sessionService]);

  const returnToOverview = React.useCallback(async () => {
    const current = sessionRef.current;
    if (!current || returnState === 'saving') return;
    setReturnState('saving');
    try {
      const attempt = await lifecycleRef.current?.saveDraftAndStop();
      const saved = await sessionService.saveCurrentAttempt(
        current,
        attempt?.id ?? current.currentAttemptId
      );
      applySession(saved);
      navigate(`/review/plans/${encodeURIComponent(saved.planId)}`);
    } catch {
      setReturnState('failed');
    }
  }, [applySession, navigate, returnState, sessionService]);

  const advanceCompletedAttempt = React.useCallback(
    async (
      current: ReviewPracticeSession,
      completedAttempt: PracticeAttempt
    ) => {
      if (current.practiceMode === 'exam') {
        const advanced = await sessionService.advance(current, {
          newlyDueCardIds: [],
          completedAttempt,
        });
        applySession(advanced);
        if (advanced.status !== 'completed') return;
        const examCardIds = advanced.queueItems.map(item => item.cardId);
        const completedAt = Date.now();
        const examCardFacts = bundle
          ? getReviewPlanExamCardFacts(bundle)
          : { planCardIds: [], highPriorityCardIds: [] };
        await settleAndSaveReviewPlanExam({
          facade,
          planId: advanced.planId,
          planVersionId: advanced.planVersionId,
          examId: `exam:${advanced.planId}:${completedAt}`,
          completedAt,
          sessionStartedAt: advanced.startedAt,
          examCardIds,
          ...examCardFacts,
        });
        navigate(`/review/plans/${encodeURIComponent(advanced.planId)}`);
        return;
      }
      const advanced = await sessionService.advance(current, {
        // 会话队列在开始时已冻结；完成一张不能用刷新后的页面队列改写本轮顺序。
        newlyDueCardIds: [],
        completedAttempt,
      });
      applySession(advanced);
      const isAheadOnlyScheduledSession =
        current.practiceMode === 'scheduled' &&
        current.queueItems.length > 0 &&
        current.queueItems.every(item => item.recommendation?.kind === 'ahead');
      if (advanced.status === 'completed' && isAheadOnlyScheduledSession) {
        navigate(`/review/plans/${encodeURIComponent(advanced.planId)}`);
        return;
      }
      if (
        current.practiceMode === 'consolidation' &&
        advanced.status === 'completed'
      ) {
        navigate(`/review/plans/${encodeURIComponent(advanced.planId)}`);
        return;
      }
      if (
        advanced.status === 'completed' ||
        completedRecommendationSubset(current, advanced)
      )
        navigate(`/review/plans/${encodeURIComponent(advanced.planId)}`);
    },
    [applySession, bundle, facade, navigate, sessionService]
  );

  const retryAdvance = React.useCallback(async () => {
    const current = sessionRef.current;
    const failure = advanceFailure;
    if (!current || !failure) return;
    setAdvanceFailure(undefined);
    try {
      await advanceCompletedAttempt(current, failure.completedAttempt);
    } catch {
      setAdvanceFailure(failure);
    }
  }, [advanceCompletedAttempt, advanceFailure]);

  if (loadState !== 'ready' || !session || !bundle) {
    return (
      <ReviewPracticePageState
        actionLabel={loadState === 'unrecoverable' ? '返回复习总览' : undefined}
        description={
          loadState === 'unrecoverable'
            ? '会话可能已完成、所属计划已归档或锁定版本不可恢复。'
            : '正在恢复稳定队列、当前卡片和未完成草稿。'
        }
        onAction={
          loadState === 'unrecoverable' ? () => navigate('/review') : undefined
        }
        status={
          loadState === 'unrecoverable' ? 'session_unrecoverable' : 'restoring'
        }
        title={
          loadState === 'unrecoverable'
            ? '本轮专注复习无法恢复'
            : '正在恢复专注复习'
        }
      />
    );
  }

  const currentQueueItem = session.queueItems[session.currentIndex];
  const cardId = currentQueueItem?.cardId;
  if (!currentQueueItem || !cardId) {
    return (
      <ReviewPracticePageState
        actionLabel="返回复习总览"
        description="稳定队列中没有可恢复的当前卡片。"
        onAction={() => navigate('/review')}
        status="session_unrecoverable"
        title="本轮专注复习无法恢复"
      />
    );
  }
  const activeStageId = bundle.stages.find(stage => stage.kind === 'main')?.id;
  const requiresAiReview = requiresAiReviewForStage(
    bundle.stages.find(stage => stage.id === activeStageId)
  );

  return (
    <ReviewPracticePageShell
      headerActions={
        <NotificationHistoryControl
          {...notifications}
          onAction={({ messageId, actionId }) => {
            const record = notifications.history.find(
              item => item.id === messageId
            );
            const action = [record?.action, record?.secondaryAction].find(
              item => item?.id === actionId
            );
            if (!action) return;
            if (action.id !== 'open_session') notifications.markRead(messageId);
            runNotificationNavigation(action, {
              openSession: targetId => {
                const current = sessionRef.current;
                if (!current || returnState === 'saving') return;
                setReturnState('saving');
                void (async () => {
                  const attempt =
                    await lifecycleRef.current?.saveDraftAndStop();
                  await sessionService.saveCurrentAttempt(
                    current,
                    attempt?.id ?? current.currentAttemptId
                  );
                  const service = getInterviewReplayRuntime().service;
                  const opened = await openNotificationSession(targetId, {
                    selectSession: id => service.selectSession(id),
                    getViewState: () => service.getViewState(),
                    onUnavailable: () =>
                      getNotificationRuntime().center.notify({
                        level: 'warning',
                        code: 'notification_session_unavailable',
                        message: '关联会话不可用，可能已被删除。',
                        messageTranslation: { key: 'sessionUnavailable' },
                      }),
                  });
                  if (!opened) {
                    setReturnState('idle');
                    return;
                  }
                  notifications.markRead(messageId);
                  navigate('/');
                })().catch(() => setReturnState('failed'));
              },
              openSettings: target =>
                navigate('/settings', { state: { settingsTarget: target } }),
              openExternal: url => {
                void window.App?.external.openExternal(url);
              },
              contactSupport: () => navigate('/about'),
              purchaseUrl:
                actionId === 'open_web_purchase'
                  ? resolveWebPurchaseUrl()
                  : null,
            });
          }}
        />
      }
      currentCardNumber={session.currentIndex + 1}
      isReturning={returnState === 'saving'}
      onReturnToOverview={() => void returnToOverview()}
      practiceLayout="question-first"
      planTitle={bundle.version.title}
      practiceModeLabel={
        session.practiceMode === 'consolidation'
          ? reviewPlanModelText(
              'completion.mode.consolidation',
              '巩固练习 · 不改变 FSRS'
            )
          : session.practiceMode === 'reinforcement'
            ? reviewPlanModelText(
                'completion.mode.reinforcement',
                '额外强化 · 不改变 FSRS'
              )
            : session.practiceMode === 'exam'
              ? reviewPlanModelText(
                  'completion.mode.exam',
                  '模拟考试 · 不改变 FSRS'
                )
              : currentQueueItem.practiceMode === 'reinforcement'
                ? reviewPlanModelText(
                    'completion.mode.reinforcement',
                    '额外强化 · 不改变 FSRS'
                  )
                : reviewPlanModelText('completion.mode.scheduled', '正式复习')
      }
      remainingMinutes={Math.max(
        1,
        (session.queueItems.length - session.currentIndex) * 4
      )}
      totalCardCount={session.queueItems.length}
    >
      {returnState === 'failed' ? (
        <ReviewPracticePageState
          actionLabel="重新保存并返回"
          description="语音停止、音频落盘或草稿保存失败；当前页面和已有证据仍保留。"
          onAction={() => void returnToOverview()}
          status="save_failed"
          title="本次复习尚未保存"
          variant="banner"
        />
      ) : null}
      {advanceFailure ? (
        <ReviewPracticePageState
          actionLabel="重试推进"
          description="本题已经保存；重试只会恢复队列位置，不会重复提交本次 FSRS 结果。"
          detail={`当前卡片：${advanceFailure.cardId}`}
          onAction={() => void retryAdvance()}
          status="save_failed"
          title="本题已保存，但队列推进失败"
          variant="banner"
        />
      ) : (
        <ReviewPracticeSessionContainer
          baselineScore={
            bundle.cards.find(card => card.cardId === cardId)?.baselineScore
          }
          cardId={cardId}
          onAdvance={async (
            /** 既有容器计算出的下一张仅作兼容，真实位置由会话推进。 */
            _nextCardId: string | undefined,
            /** 刚完成的练习事实已由 Attempt 服务原子提交。 */
            completedAttempt?: PracticeAttempt
          ) => {
            const current = sessionRef.current;
            if (!current || !completedAttempt) return;
            await advanceCompletedAttempt(current, completedAttempt);
          }}
          onAdvanceError={(_error, completedAttempt) => {
            setAdvanceFailure({ cardId, completedAttempt });
          }}
          onAttemptChange={attempt => {
            const current = sessionRef.current;
            if (!current || current.currentAttemptId === attempt.id) return;
            void sessionService
              .saveCurrentAttempt(current, attempt.id)
              .then(applySession);
          }}
          onLifecycleReady={lifecycle => {
            lifecycleRef.current = lifecycle;
          }}
          planId={session.planId}
          planVersionId={session.planVersionId}
          practiceMode={currentQueueItem.practiceMode}
          queueCardIds={session.queueItems.map(item => item.cardId)}
          currentQueueIndex={session.currentIndex}
          requiresAiReviewForStage={requiresAiReview}
          showSessionHeader={false}
        />
      )}
    </ReviewPracticePageShell>
  );
};
