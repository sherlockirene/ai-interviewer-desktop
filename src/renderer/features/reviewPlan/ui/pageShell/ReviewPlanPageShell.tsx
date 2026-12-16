import { createI18nTextProxy } from 'i18n/proxyText';
import { ArrowLeft, BookOpenCheck } from 'lucide-react';
// 全局复习页面的固定视口与紧凑导航外壳。
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

const TEXT = createI18nTextProxy('reviewPlan', 'pageShell', {
  title: '复习计划',
  description: '按计划复习原子卡片，并持续积累真实成长记录。',
  back: '返回面试',
});

/** 全局复习页固定视口外壳参数。 */
export interface ReviewPlanPageShellProps {
  /** 允许在页面内部滚动的主体内容。 */
  children: ReactNode;
}

/** 使用紧凑工具栏承载复习内容，避免页面滚动污染其他路由。 */
export const ReviewPlanPageShell = ({ children }: ReviewPlanPageShellProps) => {
  const isWindowsWindow =
    typeof window !== 'undefined' && window.App?.runtime?.platform === 'win32';

  return (
    <div
      className={`flex ${isWindowsWindow ? 'h-full w-full' : 'h-screen w-screen'} min-w-0 flex-col overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]`}
      data-testid="review-plan-page"
    >
      <header className="flex h-[4.75rem] shrink-0 items-center justify-between border-b border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 pt-7">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
            <BookOpenCheck aria-hidden="true" className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xs font-semibold text-[var(--ui-text-primary)]">
              {TEXT.title}
            </h1>
            <p className="truncate text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
              {TEXT.description}
            </p>
          </div>
        </div>
        <Link
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)]"
          to="/"
        >
          <ArrowLeft aria-hidden="true" className="h-3 w-3" />
          {TEXT.back}
        </Link>
      </header>
      <main
        className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        data-testid="review-plan-scroll-region"
      >
        {children}
      </main>
    </div>
  );
};
