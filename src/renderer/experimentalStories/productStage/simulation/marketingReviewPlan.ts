import type { PreloadAPI } from 'preload/api';
// 官网计划的内存持久化补全，复用原验收桥的练习提交及记忆版本校验。
import type { InterviewCard } from 'shared/interview-replay/types';
import type {
  CardMemoryState,
  ReviewPlan,
  ReviewPlanArtifact,
  ReviewPlanExamResult,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';

/** 用隔离仓库补全创建、生成、归档、调整流程，所有读操作反映本次写入。 */
export async function createMarketingReviewPlan(
  base: PreloadAPI['reviewPlan'],
  replay: PreloadAPI['interviewReplay']
): Promise<PreloadAPI['reviewPlan']> {
  const plans = new Map<string, ReviewPlan>(
    (await base.listPlans()).map((plan: ReviewPlan) => [
      plan.id,
      structuredClone(plan),
    ])
  );
  const bundles = new Map<string, ReviewPlanVersionBundle>();
  for (const plan of plans.values()) {
    const bundle = await base.getCurrentPlanBundle(plan.id);
    if (bundle) bundles.set(plan.id, structuredClone(bundle));
  }
  const artifacts = new Map<string, ReviewPlanArtifact>();
  const jobs = new Map<string, ReviewPlanGenerationJob>();
  const checkpoints = new Map<string, ReviewPlanGraphCheckpoint>();
  const patches = new Map<string, ReviewPlanPendingPatchRecord>();
  const exams = new Map<string, ReviewPlanExamResult[]>();
  const memories = new Map<string, CardMemoryState>();
  const setStatus = async (
    id: string,
    status: ReviewPlan['status'],
    updatedAt: number
  ) => {
    const plan = plans.get(id);
    if (plan) {
      plan.status = status;
      plan.updatedAt = updatedAt;
    }
  };
  return {
    ...base,
    getPracticeCard: async id => {
      const existing = await base.getPracticeCard(id);
      if (existing) return existing;
      for (const session of await replay.listSessions()) {
        const card = (await replay.listCards(session.id)).find(
          (card: InterviewCard) => card.cardId === id
        );
        if (card)
          return structuredClone({
            cardId: card.cardId,
            sourceSessionId: session.id,
            questionText: card.questionText,
            summary: card.summary,
            keyPoints: card.keyPoints,
            explanation: card.explanation,
            metadata: card.metadata ?? {},
            contentVersion: 1,
          });
      }
      return null;
    },
    listPlans: async query =>
      structuredClone(
        [...plans.values()].filter(plan =>
          query?.archivedOnly
            ? plan.status === 'archived'
            : query?.includeArchived || plan.status !== 'archived'
        )
      ),
    createPlan: async plan => {
      plans.set(plan.id, structuredClone(plan));
    },
    getCurrentPlanBundle: async id => {
      const bundle = bundles.get(id);
      const plan = plans.get(id);
      return bundle && plan ? structuredClone({ ...bundle, plan }) : null;
    },
    updatePlanStatus: setStatus,
    archivePlan: async (id, now) => {
      const plan = plans.get(id);
      if (plan && plan.status !== 'archived' && plan.status !== 'generating')
        plan.archivedFromStatus = plan.status;
      await setStatus(id, 'archived', now);
    },
    restorePlan: async (id, now) => {
      const plan = plans.get(id);
      if (plan) {
        await setStatus(id, plan.archivedFromStatus ?? 'active', now);
        plan.archivedFromStatus = undefined;
      }
    },
    deletePlan: async id => {
      plans.delete(id);
      bundles.delete(id);
    },
    commitPlanVersion: async input => {
      const plan = plans.get(input.planId);
      if (!plan) throw new Error('marketing_plan_missing');
      if (plan.currentVersionId !== input.expectedBaseVersionId)
        throw new Error('plan_version_conflict');
      plan.currentVersionId = input.version.id;
      plan.status = input.nextPlanStatus;
      plan.updatedAt = input.committedAt;
      bundles.set(
        plan.id,
        structuredClone({
          plan,
          version: input.version,
          stages: input.stages,
          cards: input.cards,
          newCardIntents: input.newCardIntents,
        })
      );
    },
    saveArtifact: async value => {
      artifacts.set(value.id, structuredClone(value));
    },
    getArtifact: async id =>
      structuredClone(artifacts.get(id) ?? (await base.getArtifact(id))),
    saveGenerationJob: async value => {
      jobs.set(value.id, structuredClone(value));
    },
    getGenerationJob: async id => structuredClone(jobs.get(id) ?? null),
    listGenerationJobs: async () => structuredClone([...jobs.values()]),
    saveGraphCheckpoint: async value => {
      checkpoints.set(value.threadId, structuredClone(value));
    },
    getGraphCheckpoint: async id =>
      structuredClone(checkpoints.get(id) ?? null),
    savePendingPatch: async value => {
      patches.set(value.patch.id, structuredClone(value));
    },
    getPendingPatch: async id => structuredClone(patches.get(id) ?? null),
    getLatestPendingPatch: async id =>
      structuredClone(
        [...patches.values()]
          .filter(value => value.patch.planId === id)
          .at(-1) ?? null
      ),
    getPendingPatchByInputFingerprint: async (id, version, fingerprint) =>
      structuredClone(
        [...patches.values()].find(
          value =>
            value.patch.planId === id &&
            value.patch.baseVersionId === version &&
            artifacts.get(value.patch.proposalArtifactId)?.inputFingerprint ===
              fingerprint
        ) ?? null
      ),
    saveExamResult: async (id, _version, result) => {
      exams.set(id, [...(exams.get(id) ?? []), structuredClone(result)]);
    },
    listExamResults: async id => structuredClone(exams.get(id) ?? []),
    saveCardMemoryState: async (state, expectedVersion) => {
      const previous =
        memories.get(state.cardId) ??
        (await base.listCardMemoryStates([state.cardId]))[0];
      if (
        expectedVersion !== undefined &&
        previous?.version !== expectedVersion
      )
        throw new Error('card_memory_version_conflict');
      memories.set(state.cardId, structuredClone(state));
    },
    listCardMemoryStates: async ids => {
      const initial: CardMemoryState[] = await base.listCardMemoryStates(ids);
      return structuredClone(
        ids.flatMap(
          id =>
            memories.get(id) ?? initial.find(item => item.cardId === id) ?? []
        )
      );
    },
  };
}
