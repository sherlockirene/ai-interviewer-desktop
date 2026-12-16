// 总览非内容态的无状态展示分支：加载、错误和空计划使用统一恢复入口。
import { createI18nTextProxy } from 'i18n/proxyText';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReviewPlanWorkspaceLoadError } from './hooks/useReviewPlanWorkspaceLoad';
import { ReviewPlanWorkspaceState } from './ui/workspace/ReviewPlanWorkspaceState';

const TEXT = createI18nTextProxy('reviewPlan', 'page', {
  loading: '正在恢复复习计划…',
  empty: '暂无复习计划',
  emptyDescription: '从整轮复盘中选择一个训练方向后，即可生成第一份计划。',
  emptyAction: '返回面试并选择方向',
  errorAction: '重新加载',
  loadError: {
    load_failed: {
      title: '复习计划加载失败',
      description: '计划数据暂时无法读取，请重新加载后再试。',
    },
    review_plan_policy_invalid: {
      title: '复习计划策略数据损坏',
      description:
        '阶段策略数据损坏，应用不会按旧规则继续执行。请重新加载后再试。',
    },
    review_plan_policy_version_unsupported: {
      title: '复习计划策略版本不受支持',
      description: '当前阶段策略版本不受支持，请重新加载后再试。',
    },
  },
});

/** 总览加载、错误和空计划的展示输入。 */
export type ReviewPlanOverviewWorkspaceStateBranchProps =
  | { state: 'loading' }
  | {
      state: 'error';
      error: ReviewPlanWorkspaceLoadError;
      onReload: () => void;
    }
  | { state: 'empty' };

/** 总览内容尚未准备好时的稳定恢复 UI。 */
export const ReviewPlanOverviewWorkspaceStateBranch = (
  props: ReviewPlanOverviewWorkspaceStateBranchProps
) => {
  if (props.state === 'loading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-xs text-[var(--ui-text-secondary)]">
        {TEXT.loading}
      </div>
    );
  }
  if (props.state === 'error') {
    const copy = TEXT.loadError[props.error as ReviewPlanWorkspaceLoadError];
    return (
      <ReviewPlanWorkspaceState
        actionLabel={TEXT.errorAction}
        description={copy.description}
        onAction={props.onReload}
        status="load_failed"
        title={copy.title}
      />
    );
  }
  return (
    <section className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
        <Sparkles aria-hidden="true" className="h-5 w-5" />
      </span>
      <h2 className="mt-4 text-base font-semibold text-[var(--ui-text-primary)]">
        {TEXT.empty}
      </h2>
      <p className="mt-2 max-w-md text-xs leading-5 text-[var(--ui-text-secondary)]">
        {TEXT.emptyDescription}
      </p>
      <Link
        className="mt-5 inline-flex items-center gap-2 rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] px-4 py-2 text-xs font-medium text-[var(--ui-status-info)] transition-colors hover:bg-[var(--ui-status-info-surface)]"
        to="/"
      >
        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
        {TEXT.emptyAction}
      </Link>
    </section>
  );
};
