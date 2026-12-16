/** 复习工作区一级章节卡：统一材质、边界和安全内边距。 */
export const REVIEW_PLAN_SECTION_SURFACE =
  'rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-5';

/** 章节卡内部的数据组与图表弱卡：保留材质区分，避免重复描边。 */
export const REVIEW_PLAN_SUPPORT_SURFACE =
  'rounded-lg bg-[var(--ui-surface-raised)]';

/** 关键复习入口的轻强调表面；圆角与普通弱卡保持同一层级。 */
export const REVIEW_PLAN_HIGHLIGHT_SURFACE =
  'rounded-lg bg-[var(--ui-status-info-surface)]';

/** 一级章节内的并列子章节标题。 */
export const REVIEW_PLAN_SUBSECTION_TITLE =
  'text-[length:var(--ui-font-size-11px)] font-medium leading-4 text-[var(--ui-text-primary)]';

/** 队列分组标题，低于章节标题一级。 */
export const REVIEW_PLAN_GROUP_TITLE =
  'text-[length:var(--ui-font-size-10px)] font-medium leading-4 text-[var(--ui-text-primary)]';

/** 队列与练习记录共用的辅助信息字级。 */
export const REVIEW_PLAN_META_TEXT =
  'text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]';

/** 同一章节内用于区分内容组的低对比细分隔线。 */
export const REVIEW_PLAN_SECTION_DIVIDER = 'border-t border-[var(--ui-border)]';

/** 复习模块各一级章节标题统一左上对齐与字号。 */
export const REVIEW_PLAN_SECTION_TITLE =
  'text-sm font-semibold text-[var(--ui-text-primary)]';
