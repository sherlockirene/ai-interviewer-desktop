// 中文：完整应用验收 Story 的复习计划数据，只提供可丢弃的内存实现。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardMemoryState,
  CardReviewLog,
  CommitPracticeReviewInput,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanArtifact,
  ReviewPlanEvaluation,
  ReviewPlanProposal,
  ReviewPlanVersionBundle,
  ReviewPracticeCard,
  ReviewPracticeSession,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type {
  CardQuestionSpeechAsset,
  SaveCardQuestionSpeechInput,
} from 'shared/tts/cardQuestionSpeech';
import { WORKSPACE_CARD_TITLES } from './fixtures/reviewPlan/reviewPlanDomainSnapshot';
import {
  createEnglishReviewPlanOverviewInput,
  getEnglishReviewPracticeContent,
  localizeReviewMetadataForStory,
} from './fixtures/reviewPlan/englishReviewPlanFixture';

import { ACCEPTANCE_EXTERNAL_INPUTS } from './acceptanceEnvironment';
const FIXTURE_NOW = ACCEPTANCE_EXTERNAL_INPUTS.now;

/** 中文：验收计划首屏与缓存专题题卡的参考内容，其余题目使用完整通用复习框架。 */
const PRACTICE_CARD_REFERENCE_CONTENT: Readonly<
  Record<
    string,
    Pick<ReviewPracticeCard, 'summary' | 'keyPoints' | 'explanation'>
  >
> = {
  '线上慢查询如何定位与优化？': {
    summary:
      '先用慢日志和执行计划定位高耗时环节，再结合索引、数据分布与锁等待验证瓶颈。',
    keyPoints: [
      '明确查询耗时、扫描行数、调用频率与影响范围，先确认优化目标。',
      '检查 EXPLAIN、索引选择性、回表、排序和锁等待，避免只凭 SQL 外观猜测。',
      '在可比流量下验证延迟与资源变化，并准备灰度观察和回滚方案。',
    ],
    explanation:
      '完整排查要形成“现象—证据—假设—验证—回归”的闭环；索引优化还要评估写入成本、数据分布变化和线上回滚风险。',
  },
  '在高并发下如何保证缓存与数据库一致性？': {
    summary:
      '先明确业务可接受的一致性等级，再用旁路缓存、可靠删除和异步补偿控制不一致窗口。',
    keyPoints: [
      '写路径优先提交数据库，再删除缓存，避免旧值被并发读回。',
      '删除失败进入可靠消息或任务表，按幂等键重试并处理重复执行。',
      '用 binlog 订阅、对账任务和指标告警兜底，量化不一致窗口。',
    ],
    explanation:
      '回答应覆盖一致性目标、正常读写路径、并发竞争和失败恢复；若业务要求强一致，应明确缓存不再适合作为权威读路径。',
  },
};

/** 中文：给每道演示题提供可阅读的完整参考区，避免正式复习页出现空摘要占位。 */
const getPracticeCardReferenceContent = (
  questionText: string,
  language: 'zh-CN' | 'en'
): Pick<ReviewPracticeCard, 'summary' | 'keyPoints' | 'explanation'> =>
  language === 'en'
    ? getEnglishReviewPracticeContent(questionText, language)
    : (PRACTICE_CARD_REFERENCE_CONTENT[questionText] ?? {
        summary: `围绕“${questionText}”，先明确目标与约束，再组织可验证的解决方案。`,
        keyPoints: [
          '先给出结论，并说明问题目标、前提和关键约束。',
          '展开核心步骤与方案取舍，解释适用边界和主要风险。',
          '补充失败处理、验证指标、监控信号与回退方式。',
        ],
        explanation:
          '复习时检查回答是否形成“目标—依据—行动—验证”闭环，避免只罗列术语；涉及失败场景时，应说明如何发现问题、控制影响并恢复。',
      });

interface MemoryReviewPlanStore {
  /** 中文：当前 Story 展示的真实计划与不可变版本快照。 */
  bundle: ReviewPlanVersionBundle;
  /** 中文：计划卡片对应的正式复习原子卡内容。 */
  practiceCards: Map<string, ReviewPracticeCard>;
  /** 中文：已完成练习及对应的单卡复盘历史。 */
  attempts: PracticeAttempt[];
  reviewsByAttemptId: Record<string, CardReviewMetadata>;
  artifacts: Map<string, ReviewPlanArtifact>;
  /** 中文：计划卡片当前的 FSRS 记忆事实与迁移记录。 */
  memoryStates: CardMemoryState[];
  reviewLogs: CardReviewLog[];
  /** 中文：页面首次加载后由正式队列算法生成并保存的本地日快照。 */
  queuesByDate: Map<string, DailyQueueSnapshot>;
  /** 中文：总览重新计算出的确定性评估，仅在当前 Story 生命周期保存。 */
  evaluationsByPlanId: Map<string, ReviewPlanEvaluation>;
  /** 中文：正式整轮复盘组件创建的方向建议，仅保存在内存中。 */
  directionsById: Map<string, StudyDirectionProposal>;
  /** 中文：正式练习页创建和推进的会话快照，仅保存在当前 Story 生命周期。 */
  practiceSessionsById: Map<string, ReviewPracticeSession>;
}

/** 创建与正式复习计划契约一致、时间靠近验收场景的演示快照。 */
const createMemoryReviewPlanStore = (
  language: 'zh-CN' | 'en'
): MemoryReviewPlanStore => {
  const source = createEnglishReviewPlanOverviewInput(language);
  const sourceNow = source.now ?? FIXTURE_NOW;
  const sourceAttempts = source.attempts ?? [];
  const sourceReviews = Object.fromEntries(
    Object.entries(source.reviewsByAttemptId ?? {}).map(
      ([attemptId, review]) => [
        attemptId,
        localizeReviewMetadataForStory(review, language),
      ]
    )
  );
  const sourceMemoryStates = source.memoryStates ?? [];
  const sourceReviewLogs = source.reviewLogs ?? [];
  const offset = FIXTURE_NOW - sourceNow;
  const shiftTime = (value: number) => value + offset;
  const proposalArtifactId = 'artifact-plan-backend-proposal';
  const bundle: ReviewPlanVersionBundle = {
    ...source.bundle,
    plan: {
      ...source.bundle.plan,
      createdAt: shiftTime(source.bundle.plan.createdAt),
      updatedAt: shiftTime(source.bundle.plan.updatedAt),
    },
    version: {
      ...source.bundle.version,
      proposalArtifactId,
      createdAt: shiftTime(source.bundle.version.createdAt),
    },
  };
  const attempts = sourceAttempts.map(attempt => ({
    ...attempt,
    // Story 展示稳定的历史练习，不制造依赖真实 AI Provider 的自动诊断请求。
    ...(attempt.id === 'attempt-cache-history'
      ? { selfRating: 'good' as const }
      : {}),
    startedAt: shiftTime(attempt.startedAt),
    ...(attempt.completedAt === undefined
      ? {}
      : { completedAt: shiftTime(attempt.completedAt) }),
    cardSnapshot: {
      ...attempt.cardSnapshot,
      capturedAt: shiftTime(attempt.cardSnapshot.capturedAt),
    },
  }));
  const initialEvaluation = source.evaluation
    ? {
        ...source.evaluation,
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        windowStartAt: shiftTime(source.evaluation.windowStartAt),
        windowEndAt: shiftTime(source.evaluation.windowEndAt),
        createdAt: shiftTime(source.evaluation.createdAt),
        triggerReasons: [],
        aiStatus: 'not_requested' as const,
        aiArtifactId: undefined,
        aiErrorCode: undefined,
      }
    : undefined;
  const reviewsByAttemptId = Object.fromEntries(
    Object.entries(sourceReviews).map(([attemptId, review]) => [
      attemptId,
      {
        ...review,
        ...(review.generatedAt === undefined
          ? {}
          : { generatedAt: shiftTime(review.generatedAt) }),
      },
    ])
  );
  const artifacts = new Map<string, ReviewPlanArtifact>();
  for (const attempt of attempts) {
    const artifactId = attempt.aiReviewArtifactId;
    const review = reviewsByAttemptId[attempt.id];
    if (!artifactId || !review) continue;
    artifacts.set(artifactId, {
      id: artifactId,
      kind: 'attempt_review',
      payload: review,
      inputFingerprint: review.inputHash,
      createdAt: review.generatedAt ?? attempt.completedAt ?? attempt.startedAt,
    });
  }
  const proposal: ReviewPlanProposal = {
    title: bundle.version.title,
    goal: bundle.version.goal,
    rationale: bundle.version.rationale,
    suggestedDurationDays: bundle.version.durationDays,
    suggestedDailyMinutes: bundle.version.dailyMinutes,
    stages: bundle.stages.map(stage => {
      const stageRules = [...stage.successCriteria];
      const hasExposureRule = stageRules.some(rule =>
        ['minimum_attempts', 'card_coverage'].includes(rule.type)
      );
      const hasMasteryRule = stageRules.some(rule =>
        ['rating_streak', 'ai_score_threshold'].includes(rule.type)
      );
      if (!hasExposureRule) {
        stageRules.push({ type: 'minimum_attempts', count: 1 });
      }
      if (!hasMasteryRule) {
        stageRules.push({ type: 'rating_streak', rating: 'good', count: 1 });
      }
      return {
        order: stage.order,
        title: stage.title,
        objective: stage.objective,
        focusAreas: [...stage.focusAreas],
        relatedEvidenceIds: bundle.cards
          .filter(card => card.stageId === stage.id)
          .map(card => card.cardId),
        successCriteria: stageRules,
      };
    }),
    cardAssignments: bundle.cards.map(card => ({
      evidenceId: card.cardId,
      stageOrder:
        bundle.stages.find(stage => stage.id === card.stageId)?.order ?? 0,
      priority: card.priority,
      reason: card.reason,
    })),
    newCardIntents: [],
    successCriteria: [...bundle.version.successCriteria],
  };
  artifacts.set(proposalArtifactId, {
    id: proposalArtifactId,
    kind: 'plan_proposal',
    payload: proposal,
    inputFingerprint: 'full-application-acceptance-review-plan',
    createdAt: bundle.version.createdAt,
  });

  return {
    bundle,
    practiceCards: new Map(
      bundle.cards.map(({ cardId }) => {
        const questionText =
          source.cardTitles?.[cardId] ??
          WORKSPACE_CARD_TITLES[cardId] ??
          '复习问题';
        return [
          cardId,
          {
            cardId,
            questionText,
            ...getPracticeCardReferenceContent(questionText, language),
            metadata: {},
            contentVersion: 1,
          },
        ];
      })
    ),
    attempts,
    reviewsByAttemptId,
    artifacts,
    memoryStates: sourceMemoryStates.map(state => ({
      ...state,
      dueAt: shiftTime(state.dueAt),
      ...(state.lastReviewedAt === undefined
        ? {}
        : { lastReviewedAt: shiftTime(state.lastReviewedAt) }),
    })),
    reviewLogs: sourceReviewLogs.map(log => ({
      ...log,
      reviewedAt: shiftTime(log.reviewedAt),
    })),
    queuesByDate: new Map(),
    evaluationsByPlanId: new Map(
      initialEvaluation ? [[bundle.plan.id, initialEvaluation]] : []
    ),
    directionsById: new Map(),
    practiceSessionsById: new Map(),
  };
};

/** 构造正式页面可用的内存桥接；Story 中的写入不会进入持久化或网络。 */
export const createFullApplicationAcceptanceReviewPlanBridge = (
  examSession: boolean | 'scheduled' = false,
  language: 'zh-CN' | 'en' = 'zh-CN',
  /** 正式数据库中与复习卡共享的面试题卡。 */
  getReplayCard?: (cardId: string) => ReviewPracticeCard | null
) => {
  const store = createMemoryReviewPlanStore(language);
  const speechAssets = new Map<string, CardQuestionSpeechAsset>();
  const speechHistory = new Map<string, CardQuestionSpeechAsset[]>();
  if (examSession) {
    const sessionId =
      examSession === 'scheduled'
        ? 'acceptance-tts-review'
        : 'acceptance-tts-exam';
    const mode = examSession === 'scheduled' ? 'scheduled' : 'exam';
    store.practiceSessionsById.set(sessionId, {
      sessionId,
      planId: store.bundle.plan.id,
      planVersionId: store.bundle.version.id,
      practiceMode: mode,
      queueItems: store.bundle.cards.slice(0, 2).map((card, index) => ({
        id: `exam-${index}`,
        cardId: card.cardId,
        practiceMode: mode,
      })),
      currentIndex: 0,
      status: 'active',
      startedAt: FIXTURE_NOW,
      updatedAt: FIXTURE_NOW,
    });
  }
  return {
    /** 卡片语音只在当前验收安装的内存中保存。 */
    getCardQuestionSpeech: async (cardId: string) =>
      structuredClone(speechAssets.get(cardId) ?? null),
    getCardQuestionSpeechHistory: async (cardId: string) =>
      structuredClone([
        ...(speechHistory.get(cardId) ?? []),
        ...(speechAssets.has(cardId) ? [speechAssets.get(cardId)!] : []),
      ]),
    deleteCardQuestionSpeech: async (cardId: string, assetId: string) => {
      speechHistory.set(
        cardId,
        (speechHistory.get(cardId) ?? []).filter(item => item.id !== assetId)
      );
      if (speechAssets.get(cardId)?.id === assetId) speechAssets.delete(cardId);
    },
    saveCardQuestionSpeech: async ({
      asset,
      replaceAssetId,
    }: SaveCardQuestionSpeechInput) => {
      if (
        (store.practiceCards.get(asset.cardId) ?? getReplayCard?.(asset.cardId))
          ?.questionText !== asset.questionText
      )
        throw new Error('card_speech_card_unavailable');
      const previous = speechAssets.get(asset.cardId);
      if (replaceAssetId && previous?.id !== replaceAssetId)
        throw new Error('card_speech_conflict');
      if (previous && !replaceAssetId) return structuredClone(previous);
      if (previous)
        speechHistory.set(asset.cardId, [
          ...(speechHistory.get(asset.cardId) ?? []),
          previous,
        ]);
      speechAssets.set(asset.cardId, structuredClone(asset));
      return structuredClone(asset);
    },

    /** 中文：完整验收只展示一份进行中的计划，并保持归档筛选语义。 */
    listPlans: async (query?: { archivedOnly?: boolean }) =>
      query?.archivedOnly ? [] : [structuredClone(store.bundle.plan)],
    /** 中文：仅返回与当前演示计划标识匹配的版本快照。 */
    getCurrentPlanBundle: async (planId: string) =>
      planId === store.bundle.plan.id ? structuredClone(store.bundle) : null,
    /** 中文：所有卡片练习历史均由上方确定性领域快照提供。 */
    listPracticeAttempts: async (cardId: string) =>
      structuredClone(
        store.attempts.filter(attempt => attempt.cardId === cardId)
      ),
    /** 中文：按练习唯一 ID 幂等保存草稿或完成态记录，仅写入 Story 内存。 */
    savePracticeAttempt: async (attempt: PracticeAttempt) => {
      const next = structuredClone(attempt);
      const existingIndex = store.attempts.findIndex(
        current => current.id === next.id
      );
      const existing =
        existingIndex === -1 ? undefined : store.attempts[existingIndex];
      if (existing && existing.status !== 'draft') {
        return structuredClone(existing);
      }
      if (existingIndex === -1) {
        store.attempts.push(next);
      } else {
        store.attempts[existingIndex] = next;
      }
      return structuredClone(next);
    },
    /** 中文：仿正式原子提交边界，在 Story 内同步更新 Attempt、FSRS 状态和日志。 */
    commitPracticeReview: async (input: CommitPracticeReviewInput) => {
      if (
        input.attempt.status !== 'completed' ||
        input.reviewLog.attemptId !== input.attempt.id ||
        input.reviewLog.cardId !== input.attempt.cardId ||
        input.memoryState.cardId !== input.attempt.cardId
      ) {
        throw new Error('practice_review_commit_input_mismatch');
      }

      const existingLog = store.reviewLogs.find(
        log => log.attemptId === input.attempt.id
      );
      if (existingLog) {
        const existingAttempt = store.attempts.find(
          attempt => attempt.id === input.attempt.id
        );
        if (!existingAttempt) {
          throw new Error('practice_review_attempt_missing');
        }
        return structuredClone(existingAttempt);
      }

      const currentState = store.memoryStates.find(
        state => state.cardId === input.attempt.cardId
      );
      if ((currentState?.version ?? 0) !== input.expectedMemoryVersion) {
        throw new Error('card_memory_version_conflict');
      }

      const savedAttempt = structuredClone(input.attempt);
      const attemptIndex = store.attempts.findIndex(
        attempt => attempt.id === savedAttempt.id
      );
      if (attemptIndex === -1) {
        store.attempts.push(savedAttempt);
      } else {
        store.attempts[attemptIndex] = savedAttempt;
      }

      const nextState = structuredClone(input.memoryState);
      if (currentState) {
        const stateIndex = store.memoryStates.indexOf(currentState);
        store.memoryStates[stateIndex] = nextState;
      } else {
        store.memoryStates.push(nextState);
      }
      store.reviewLogs.push(structuredClone(input.reviewLog));
      return structuredClone(savedAttempt);
    },
    /** 中文：读取练习复盘产物，供正式页面构造能力成长趋势。 */
    getArtifact: async (artifactId: string) => {
      const artifact = store.artifacts.get(artifactId);
      return artifact ? structuredClone(artifact) : null;
    },
    /** 中文：计划总览仅读取当前版本的考试结果，本夹具没有模拟考试。 */
    listExamResults: async () => [],
    /** 中文：恢复当前选中计划卡片对应的 FSRS 状态。 */
    listCardMemoryStates: async (cardIds: string[]) =>
      structuredClone(
        store.memoryStates.filter(state => cardIds.includes(state.cardId))
      ),
    /** 中文：恢复不可变的记忆状态迁移日志。 */
    listCardReviewLogs: async (cardIds: string[]) =>
      structuredClone(
        store.reviewLogs.filter(log => cardIds.includes(log.cardId))
      ),
    /** 中文：读取已排期快照；首次进入时由正式逻辑计算今日队列。 */
    getDailyQueueSnapshot: async (queueDate: string) =>
      structuredClone(store.queuesByDate.get(queueDate) ?? null),
    /** 中文：保存正式队列算法结果，但只保存在本 Story 内存中。 */
    saveDailyQueueSnapshot: async (snapshot: DailyQueueSnapshot) => {
      store.queuesByDate.set(snapshot.queueDate, structuredClone(snapshot));
      return structuredClone(snapshot);
    },
    /** 中文：返回正式页面需要的原子练习卡片内容。 */
    getPracticeCard: async (cardId: string) => {
      const card = store.practiceCards.get(cardId) ?? getReplayCard?.(cardId);
      return card ? structuredClone(card) : null;
    },
    /** 中文：总览启动时会按真实算法刷新评估并将结果写入内存。 */
    getLatestEvaluation: async (planId: string) =>
      structuredClone(store.evaluationsByPlanId.get(planId) ?? null),
    /** 中文：保存总览计算结果，不调用 AI 或真实持久层。 */
    saveEvaluation: async (evaluation: ReviewPlanEvaluation) => {
      store.evaluationsByPlanId.set(
        evaluation.planId,
        structuredClone(evaluation)
      );
      return structuredClone(evaluation);
    },
    /** 中文：空任务和空恢复状态阻止页面加载时启动任何生成操作。 */
    listGenerationJobs: async () => [],
    getGenerationJob: async () => null,
    /** 中文：按计划读取最近更新的未完成练习会话，支持正式页面恢复入口。 */
    getActivePracticeSession: async (planId: string) => {
      const session = [...store.practiceSessionsById.values()]
        .filter(item => item.planId === planId && item.status === 'active')
        .sort(
          (left, right) =>
            right.updatedAt - left.updatedAt ||
            left.sessionId.localeCompare(right.sessionId)
        )[0];
      return session ? structuredClone(session) : null;
    },
    /** 中文：在内存中保存或推进正式练习服务提交的会话快照。 */
    savePracticeSession: async (session: ReviewPracticeSession) => {
      const current = store.practiceSessionsById.get(session.sessionId);
      if (current && current.status !== 'active') {
        return structuredClone(current);
      }
      if (current && session.updatedAt < current.updatedAt) {
        return structuredClone(current);
      }
      const next = structuredClone(session);
      store.practiceSessionsById.set(next.sessionId, next);
      return structuredClone(next);
    },
    /** 中文：按正式路由会话 ID 恢复 Story 内存中的完整练习快照。 */
    getPracticeSession: async (sessionId: string) =>
      structuredClone(store.practiceSessionsById.get(sessionId) ?? null),
    getLatestPendingPatch: async () => null,
    getGraphCheckpoint: async () => null,
    getPendingPatch: async () => null,
    /** 中文：保存正式总览生成的方向建议，但不触达真实业务存储。 */
    saveStudyDirectionProposal: async (proposal: StudyDirectionProposal) => {
      store.directionsById.set(proposal.id, structuredClone(proposal));
      return structuredClone(proposal);
    },
    /** 中文：读取 Story 生命周期内由正式页面写入的方向建议。 */
    getStudyDirectionProposal: async (id: string) =>
      structuredClone(store.directionsById.get(id) ?? null),
  };
};
