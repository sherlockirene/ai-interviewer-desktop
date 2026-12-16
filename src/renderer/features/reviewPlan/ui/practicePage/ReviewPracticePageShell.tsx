// 独立专注复习页的页面壳。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { ArrowLeft, Clock3, Layers3 } from 'lucide-react';
import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.practicePage', {
  saving: 'Saving…',
  back: 'Back to review overview',
  remaining: 'About {{minutes}} minutes remaining',
});

/** 独立专注复习页参数。 */
export interface ReviewPracticePageShellProps {
  /** 当前锁定的复习计划标题。 */
  planTitle: string;
  /** 正式复习或自主强化的用户可读模式。 */
  practiceModeLabel: string;
  /** 当前卡片在稳定队列中的序号，从 1 开始。 */
  currentCardNumber: number;
  /** 本次稳定队列的卡片总数。 */
  totalCardCount: number;
  /** 正式专注练习页在答案揭晓前使用题目优先的工作区排版。 */
  practiceLayout?: 'question-first';
  /** 当前卡及后续队列的预计剩余分钟数。 */
  remainingMinutes: number;
  /** 返回总览草稿是否正在保存。 */
  isReturning: boolean;
  /** 已验收的 Practice 或 Growth 卡片内容。 */
  children: ReactNode;
  /** 页头复用的通知等辅助入口，不占用题目工作区。 */
  headerActions?: ReactNode;
  /** 用户请求保存当前草稿并返回来源计划总览。 */
  onReturnToOverview: () => void;
}

export const ReviewPracticePageShell = (
  /** 专注页标题数据、内容与返回动作。 */ {
    planTitle,
    practiceModeLabel,
    currentCardNumber,
    totalCardCount,
    practiceLayout,
    remainingMinutes,
    isReturning,
    children,
    headerActions,
    onReturnToOverview,
  }: ReviewPracticePageShellProps
) => {
  const contentRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [currentCardNumber]);
  const isWindowsWindow =
    typeof window !== 'undefined' && window.App?.runtime?.platform === 'win32';
  const progress = Math.min(
    100,
    Math.max(0, (currentCardNumber / Math.max(1, totalCardCount)) * 100)
  );
  const pageStyle = practiceLayout
    ? ({ '--review-practice-progress': `${progress}%` } as CSSProperties)
    : undefined;

  return (
    <div
      className={`app-drag flex ${isWindowsWindow ? 'h-full w-full' : 'h-screen w-screen'} flex-col overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]`}
      data-review-practice-layout={practiceLayout}
      data-review-practice-page
      style={pageStyle}
    >
      <header
        className={`flex h-12 shrink-0 items-center gap-3 border-b border-[var(--ui-border)] ${isWindowsWindow ? 'pl-3' : 'pl-[78px]'} pr-4`}
        data-review-practice-titlebar
      >
        <button
          className="app-no-drag inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] disabled:cursor-wait disabled:opacity-50"
          data-return-to-review-overview
          disabled={isReturning}
          onClick={onReturnToOverview}
          type="button"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          {isReturning ? TEXT.saving : TEXT.back}
        </button>
        <span className="h-4 w-px shrink-0 bg-[var(--ui-surface-raised)]" />
        <div className="min-w-0">
          <p className="truncate text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
            {planTitle}
          </p>
          <p className="mt-0.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
            {practiceModeLabel}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-3 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          <span className="inline-flex items-center gap-1.5">
            <Layers3
              aria-hidden="true"
              className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
            />
            <strong
              className="font-medium tabular-nums text-[var(--ui-text-primary)]"
              data-review-progress-counter
            >
              {`${currentCardNumber} / ${totalCardCount}`}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
            {translateI18nText(
              'reviewPlan',
              'ui.legacy.practicePage.remaining',
              'About {{minutes}} minutes remaining',
              { minutes: remainingMinutes }
            )}
          </span>
          {headerActions ? (
            <span className="app-no-drag inline-flex items-center">
              {headerActions}
            </span>
          ) : null}
        </div>
      </header>
      <main
        ref={contentRef}
        className="app-no-drag min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        data-review-practice-content
      >
        <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col">
          <div className="my-auto w-full" data-review-practice-stage>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
};
