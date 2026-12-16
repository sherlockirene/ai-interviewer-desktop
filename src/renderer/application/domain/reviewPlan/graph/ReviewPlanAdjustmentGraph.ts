// 用 LangGraph 编排调整补丁生成和人工确认游标。
import { Annotation, END, START, StateGraph } from '@langchain/langgraph/web';
import type { ReviewPlanGraphState } from 'shared/review-plan/types';
import { normalizeReviewPlanAdjustmentErrorCode } from '../reviewPlanAdjustmentError';

const AdjustmentGraphState = Annotation.Root({
  planId: Annotation<string>,
  baseVersionId: Annotation<string | undefined>,
  operation: Annotation<ReviewPlanGraphState['operation']>,
  aiArtifactId: Annotation<string | undefined>,
  inputFingerprint: Annotation<string | undefined>,
  pendingPatchId: Annotation<string | undefined>,
  retryCount: Annotation<number>,
  validationStatus: Annotation<ReviewPlanGraphState['validationStatus']>,
  errorCode: Annotation<string | undefined>,
  graphSchemaVersion: Annotation<number>,
});

/** adjust Graph 所需的应用服务端口。 */
export interface ReviewPlanAdjustmentGraphDependencies {
  /** 根据持久化 ID 恢复业务真相并生成补丁。 */
  propose: (state: ReviewPlanGraphState) => Promise<{
    /** 新建或幂等复用的补丁标识。 */ pendingPatchId: string;
  }>;
  /** 批准一个等待中的重大调整。 */
  approve: (patchId: string) => Promise<void>;
  /** 拒绝一个等待中的重大调整。 */
  reject: (patchId: string) => Promise<void>;
  /** 只持久化轻量 Graph 游标。 */
  saveCheckpoint: (state: ReviewPlanGraphState) => Promise<void>;
}

/** 执行可恢复、可人工中断的计划调整 Graph。 */
export class ReviewPlanAdjustmentGraph {
  public constructor(
    /** Graph 节点副作用端口。 */
    private readonly deps: ReviewPlanAdjustmentGraphDependencies
  ) {}

  /** 生成补丁；已有补丁 ID 时直接幂等恢复。 */
  public async run(
    /** 不含计划全量或 AI 正文的轻量状态。 */
    initialState: ReviewPlanGraphState
  ): Promise<ReviewPlanGraphState> {
    const graph = new StateGraph(AdjustmentGraphState)
      .addNode('propose', async (state: typeof AdjustmentGraphState.State) =>
        state.pendingPatchId ? {} : this.deps.propose(state)
      )
      .addEdge(START, 'propose')
      .addEdge('propose', END)
      .compile();
    try {
      if (!initialState.pendingPatchId) {
        await this.deps.saveCheckpoint({
          ...initialState,
          validationStatus: 'pending',
        });
      }
      const result = (await graph.invoke(initialState)) as ReviewPlanGraphState;
      const completedState: ReviewPlanGraphState = {
        ...result,
        validationStatus:
          result.validationStatus === 'blocked'
            ? 'blocked'
            : result.pendingPatchId
              ? 'valid'
              : result.validationStatus,
      };
      await this.deps.saveCheckpoint(completedState);
      return completedState;
    } catch (error) {
      const failedState: ReviewPlanGraphState = {
        ...initialState,
        validationStatus: 'blocked',
        errorCode: normalizeReviewPlanAdjustmentErrorCode(error),
      };
      await this.deps.saveCheckpoint(failedState);
      return failedState;
    }
  }

  /** 从人工中断点批准重大调整。 */
  public async approve(
    /** 含等待补丁 ID 的轻量状态。 */
    state: ReviewPlanGraphState
  ): Promise<ReviewPlanGraphState> {
    if (!state.pendingPatchId) throw new Error('review_plan_patch_not_found');
    try {
      await this.deps.approve(state.pendingPatchId);
      const completedState: ReviewPlanGraphState = {
        ...state,
        pendingPatchId: undefined,
        validationStatus: 'valid',
        errorCode: undefined,
      };
      await this.deps.saveCheckpoint(completedState);
      return completedState;
    } catch (error) {
      const blockedState: ReviewPlanGraphState = {
        ...state,
        validationStatus: 'blocked',
        errorCode: normalizeReviewPlanAdjustmentErrorCode(error),
      };
      await this.deps.saveCheckpoint(blockedState);
      return blockedState;
    }
  }

  /** 从人工中断点拒绝重大调整。 */
  public async reject(
    /** 含等待补丁 ID 的轻量状态。 */
    state: ReviewPlanGraphState
  ): Promise<ReviewPlanGraphState> {
    if (!state.pendingPatchId) throw new Error('review_plan_patch_not_found');
    try {
      await this.deps.reject(state.pendingPatchId);
      const completedState: ReviewPlanGraphState = {
        ...state,
        pendingPatchId: undefined,
        validationStatus: 'valid',
        errorCode: undefined,
      };
      await this.deps.saveCheckpoint(completedState);
      return completedState;
    } catch (error) {
      const blockedState: ReviewPlanGraphState = {
        ...state,
        validationStatus: 'blocked',
        errorCode: normalizeReviewPlanAdjustmentErrorCode(error),
      };
      await this.deps.saveCheckpoint(blockedState);
      return blockedState;
    }
  }
}
