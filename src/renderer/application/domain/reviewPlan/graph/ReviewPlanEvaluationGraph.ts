// 使用 LangGraph 编排计划评估增强；Graph State 只保存轻量业务游标。
import { Annotation, END, START, StateGraph } from '@langchain/langgraph/web';
import type { ReviewPlanGraphState } from 'shared/review-plan/types';

const EvaluationGraphState = Annotation.Root({
  planId: Annotation<string>,
  baseVersionId: Annotation<string | undefined>,
  operation: Annotation<ReviewPlanGraphState['operation']>,
  evaluationId: Annotation<string | undefined>,
  aiArtifactId: Annotation<string | undefined>,
  inputFingerprint: Annotation<string | undefined>,
  retryCount: Annotation<number>,
  validationStatus: Annotation<ReviewPlanGraphState['validationStatus']>,
  errorCode: Annotation<string | undefined>,
  graphSchemaVersion: Annotation<number>,
});

/** evaluate Graph 的应用服务端口。 */
export interface ReviewPlanEvaluationGraphDependencies {
  /** 仅按轻量标识恢复业务事实并执行诊断。 */
  diagnose: (state: ReviewPlanGraphState) => Promise<{
    /** 成功或部分成功时持久化的产物标识。 */
    aiArtifactId?: string;
    /** 失败时供恢复 UI 使用的稳定错误码。 */
    errorCode?: string;
  }>;
  /** 持久化最终游标，供关闭程序后恢复。 */
  saveCheckpoint: (state: ReviewPlanGraphState) => Promise<void>;
}

/** 执行可重放的计划 AI 诊断 Graph。 */
export class ReviewPlanEvaluationGraph {
  public constructor(
    /** Graph 节点所需的应用层副作用。 */
    private readonly deps: ReviewPlanEvaluationGraphDependencies
  ) {}

  /** 已有关联产物时直接完成，否则从持久化 ID 恢复诊断。 */
  public async run(
    /** 不含题目、回答或 Prompt 的轻量初始状态。 */
    initialState: ReviewPlanGraphState
  ): Promise<ReviewPlanGraphState> {
    const graph = new StateGraph(EvaluationGraphState)
      .addNode('diagnose', async (state: typeof EvaluationGraphState.State) => {
        if (state.aiArtifactId) return {};
        try {
          const result = await this.deps.diagnose(state);
          return result.aiArtifactId
            ? { ...result, validationStatus: 'valid' as const }
            : {
                validationStatus: 'blocked' as const,
                errorCode:
                  result.errorCode ?? 'review_plan_diagnosis_failed',
              };
        } catch {
          return {
            validationStatus: 'blocked' as const,
            errorCode: 'review_plan_diagnosis_failed',
          };
        }
      })
      .addEdge(START, 'diagnose')
      .addEdge('diagnose', END)
      .compile();
    const pendingState: ReviewPlanGraphState = initialState.aiArtifactId
      ? initialState
      : { ...initialState, validationStatus: 'pending', errorCode: undefined };
    if (!initialState.aiArtifactId && initialState.validationStatus !== 'pending') {
      await this.deps.saveCheckpoint(pendingState);
    }
    const result = (await graph.invoke(pendingState)) as ReviewPlanGraphState;
    const completedState: ReviewPlanGraphState = {
      ...result,
      validationStatus: result.aiArtifactId
        ? 'valid'
        : result.validationStatus,
    };
    await this.deps.saveCheckpoint(completedState);
    return completedState;
  }
}
