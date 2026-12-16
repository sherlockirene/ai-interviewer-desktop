// 使用 LangGraph 编排完整计划生成、校验和激活，不保存业务正文。
// Renderer 使用官方 web 入口，避免把 Node async_hooks 打入浏览器包。
import { Annotation, END, START, StateGraph } from '@langchain/langgraph/web';
import type { ReviewPlanGraphState } from 'shared/review-plan/types';

const GraphState = Annotation.Root({
  planId: Annotation<string>,
  baseVersionId: Annotation<string | undefined>,
  operation: Annotation<ReviewPlanGraphState['operation']>,
  directionProposalId: Annotation<string | undefined>,
  proposalArtifactId: Annotation<string | undefined>,
  previousProposalArtifactId: Annotation<string | undefined>,
  pendingPatchId: Annotation<string | undefined>,
  retryCount: Annotation<number>,
  validationStatus: Annotation<ReviewPlanGraphState['validationStatus']>,
  repairMissingLabels: Annotation<string[] | undefined>,
  fallbackApplied: Annotation<boolean | undefined>,
  graphSchemaVersion: Annotation<number>,
});

/** 判断当前 Graph 是否仍允许创建一次系统兜底。 */
const canCreateFallback = (state: ReviewPlanGraphState): boolean =>
  state.operation === 'initialize' &&
  state.baseVersionId === undefined &&
  state.fallbackApplied !== true;

/** 初始计划 Graph 各节点允许调用的应用层能力。 */
export interface ReviewPlanGraphRunnerDependencies {
  /** 生成计划并先持久化产物，返回产物标识和兜底标记。 */
  generateAndPersistArtifact: (
    state: ReviewPlanGraphState
  ) => Promise<{
    /** 已持久化的计划产物标识。 */
    proposalArtifactId: string;
    /** 本次产物是否来自初次 AI hard failure fallback。 */
    fallbackApplied?: boolean;
  }>;
  /** 创建并持久化一次 repair exhausted 的系统兜底产物。 */
  createAndPersistFallbackArtifact: (
    state: ReviewPlanGraphState
  ) => Promise<string>;
  /** 读取持久化产物并进行确定性完整度校验。 */
  validateArtifact: (state: ReviewPlanGraphState) => Promise<{
    /** 产物能否安全提交。 */
    status: 'valid' | 'blocked';
    /** 下一次修复请求必须补齐的中文缺失项。 */
    missingLabels: string[];
  }>;
  /** 原子提交已校验版本并激活计划。 */
  persistValidatedPlan: (state: ReviewPlanGraphState) => Promise<void>;
  /** 保留部分产物并把新计划标记为生成失败。 */
  markGenerationFailed: (state: ReviewPlanGraphState) => Promise<void>;
  /** 保存只含业务标识和游标的 checkpoint。 */
  saveCheckpoint: (state: ReviewPlanGraphState) => Promise<void>;
}

/** 执行可串行修复一次的初始计划 Graph。 */
export class ReviewPlanGraphRunner {
  public constructor(
    /** 所有 IO 均由 Application Service 注入。 */
    private readonly deps: ReviewPlanGraphRunnerDependencies
  ) {}

  /** 从持久化业务 ID 开始或恢复一次计划生成。 */
  public async run(
    /** 不含计划正文和卡片正文的轻量初始状态。 */
    initialState: ReviewPlanGraphState
  ): Promise<ReviewPlanGraphState> {
    let latestState: ReviewPlanGraphState = initialState;
    let failureHandlingStarted = false;
    const generate = async (state: typeof GraphState.State) => {
      latestState = state as ReviewPlanGraphState;
      const generated = await this.deps.generateAndPersistArtifact(state);
      const nextState = {
        proposalArtifactId: generated.proposalArtifactId,
        fallbackApplied: generated.fallbackApplied,
        validationStatus: 'pending' as const,
      };
      latestState = {
        ...latestState,
        ...nextState,
      };
      return nextState;
    };
    const validate = async (state: typeof GraphState.State) => {
      latestState = state as ReviewPlanGraphState;
      const result = await this.deps.validateArtifact(state);
      const nextState = {
        validationStatus: result.status,
        repairMissingLabels: result.missingLabels,
      };
      latestState = { ...latestState, ...nextState };
      return nextState;
    };
    const prepareRetry = (state: typeof GraphState.State) => {
      latestState = state as ReviewPlanGraphState;
      const nextState = {
        retryCount: state.retryCount + 1,
        previousProposalArtifactId: state.proposalArtifactId,
        proposalArtifactId: undefined,
        validationStatus: 'pending' as const,
      };
      latestState = { ...latestState, ...nextState };
      return nextState;
    };
    const createFallback = async (state: typeof GraphState.State) => {
      latestState = state as ReviewPlanGraphState;
      const proposalArtifactId =
        await this.deps.createAndPersistFallbackArtifact(state);
      const nextState = {
        proposalArtifactId,
        fallbackApplied: true,
        validationStatus: 'pending' as const,
      };
      latestState = { ...latestState, ...nextState };
      return nextState;
    };
    const persist = async (state: typeof GraphState.State) => {
      latestState = state as ReviewPlanGraphState;
      await this.deps.persistValidatedPlan(state);
      return {};
    };
    const fail = async (state: typeof GraphState.State) => {
      latestState = state as ReviewPlanGraphState;
      failureHandlingStarted = true;
      await this.deps.markGenerationFailed(state);
      return {};
    };
    const graph = new StateGraph(GraphState)
      .addNode('generate_plan', generate)
      .addNode('validate_plan', validate)
      .addNode('prepare_repair', prepareRetry)
      .addNode('create_fallback_plan', createFallback)
      .addNode('persist_plan_version', persist)
      .addNode('mark_generation_failed', fail)
      .addEdge(START, 'generate_plan')
      .addConditionalEdges('generate_plan', state =>
        state.proposalArtifactId ? 'validate_plan' : 'mark_generation_failed'
      )
      .addConditionalEdges('validate_plan', state => {
        if (state.validationStatus === 'valid') return 'persist_plan_version';
        if (state.fallbackApplied) return 'mark_generation_failed';
        return state.retryCount < 1
          ? 'prepare_repair'
          : canCreateFallback(state)
            ? 'create_fallback_plan'
            : 'mark_generation_failed';
      })
      .addEdge('prepare_repair', 'generate_plan')
      .addEdge('create_fallback_plan', 'validate_plan')
      .addEdge('persist_plan_version', END)
      .addEdge('mark_generation_failed', END)
      .compile();
    let result: ReviewPlanGraphState;
    try {
      result = (await graph.invoke(initialState)) as ReviewPlanGraphState;
    } catch (error) {
      // 校验或业务提交异常时先收敛状态，再把原系统异常交给调用方。
      const failedState: ReviewPlanGraphState = {
        ...latestState,
        validationStatus: 'blocked',
      };
      if (!failureHandlingStarted) {
        failureHandlingStarted = true;
        try {
          await this.deps.markGenerationFailed(failedState);
        } catch {
          // 失败收敛自身异常不能覆盖最初的系统异常。
        }
      }
      try {
        await this.deps.saveCheckpoint(failedState);
      } catch {
        // checkpoint 失败也只影响恢复记录，不能覆盖最初的系统异常。
      }
      throw error;
    }
    try {
      await this.deps.saveCheckpoint(result);
    } catch {
      // SQLite 业务提交是真相源；checkpoint 失败不能反向覆盖已提交的成功版本。
    }
    return result;
  }
}
