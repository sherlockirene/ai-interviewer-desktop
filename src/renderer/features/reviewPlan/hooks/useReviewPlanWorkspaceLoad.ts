// 复习工作区计划目录的真实数据加载 Hook。
import * as React from 'react';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  ReviewPlan,
  ReviewPlanGenerationJob,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';

/** 工作区加载可向产品层承诺的稳定错误码。 */
export type ReviewPlanWorkspaceLoadError =
  | 'load_failed'
  | 'review_plan_policy_invalid'
  | 'review_plan_policy_version_unsupported';

const POLICY_LOAD_ERROR_CODES = [
  'review_plan_policy_invalid',
  'review_plan_policy_version_unsupported',
] as const satisfies ReadonlyArray<
  Exclude<ReviewPlanWorkspaceLoadError, 'load_failed'>
>;

const readStableCode = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
};

const readErrorMessage = (error: unknown): string | undefined => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (typeof error !== 'object' || error === null || !('message' in error)) {
    return undefined;
  }
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : undefined;
};

const isPolicyLoadError = (
  value: string | undefined
): value is Exclude<ReviewPlanWorkspaceLoadError, 'load_failed'> =>
  typeof value === 'string' &&
  POLICY_LOAD_ERROR_CODES.some(code => code === value);

/** 将 renderer、IPC 包装后的异常映射为不泄露原始数据的稳定错误。 */
export const toReviewPlanWorkspaceLoadError = (
  error: unknown
): ReviewPlanWorkspaceLoadError => {
  const code = readStableCode(error);
  if (isPolicyLoadError(code)) return code;
  const message = readErrorMessage(error);
  const messageCode = POLICY_LOAD_ERROR_CODES.find(value =>
    message?.split(/[^a-zA-Z0-9_]+/u).includes(value)
  );
  return messageCode ?? 'load_failed';
};

/** 复习工作区目录加载结果。 */
export interface ReviewPlanWorkspaceLoadState {
  /** 包含归档项的全部长期计划。 */
  plans: ReviewPlan[];
  /** 能恢复当前版本的计划数据，以计划标识索引。 */
  bundlesByPlanId: ReadonlyMap<string, ReviewPlanVersionBundle>;
  /** 可恢复或可重试的完整计划生成任务。 */
  generationJobs: ReviewPlanGenerationJob[];
  /** 是否正在首次或手动重新加载。 */
  loading: boolean;
  /** 加载失败时的稳定错误标识。 */
  error?: ReviewPlanWorkspaceLoadError;
}

/** 加载复习计划目录并保留一个可显式重试的入口。 */
export const useReviewPlanWorkspaceLoad = (
  /** Renderer 的复习计划 IO 边界。 */ facade: ReviewPlanFacade
) => {
  const [state, setState] = React.useState<ReviewPlanWorkspaceLoadState>({
    plans: [],
    bundlesByPlanId: new Map(),
    generationJobs: [],
    loading: true,
  });

  const reload = React.useCallback(async () => {
    setState(current => ({ ...current, loading: true, error: undefined }));
    try {
      const [plans, generationJobs] = await Promise.all([
        facade.listPlans({ includeArchived: true }),
        facade.listGenerationJobs(),
      ]);
      const bundles = await Promise.all(
        plans.map(plan => facade.getCurrentPlanBundle(plan.id))
      );
      setState({
        plans,
        bundlesByPlanId: new Map(
          bundles.flatMap(bundle =>
            bundle ? [[bundle.plan.id, bundle] as const] : []
          )
        ),
        generationJobs,
        loading: false,
      });
    } catch (error) {
      setState(current => ({
        ...current,
        loading: false,
        error: toReviewPlanWorkspaceLoadError(error),
      }));
    }
  }, [facade]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
};
