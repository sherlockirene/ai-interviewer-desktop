// 共用表面与文字只表达用途；实际颜色由中央色表定义。

export const UI_SURFACE = {
  /** 应用画布表面；不是弹层或输入控件背景。 */
  surface0: 'bg-[var(--ui-surface-base)]',
  /** 常规内容卡片表面。 */
  surface1: 'bg-[var(--ui-surface-card)]',
  /** 卡片内提升层级的中性表面。 */
  surface2: 'bg-[var(--ui-surface-raised)]',
  /** 中性容器轮廓，不表达操作选中或错误状态。 */
  ring: 'ring-1 ring-[var(--ui-border)]',
  /** 悬浮表面阴影，统一由主题定义。 */
  shadow: 'shadow-[var(--ui-panel-shadow)]',
  /** 正文及重要标题。 */
  textPrimary: 'text-[color:var(--ui-text-primary)]',
  /** 辅助说明及次级标签。 */
  textSecondary: 'text-[color:var(--ui-text-secondary)]',
  /** 保留既有导出名称，映射到可读的次级文字角色。 */
  textMuted: 'text-[color:var(--ui-text-secondary)]',
  /** 低优先级提示，不用透明度降低正文对比度。 */
  textSubtle: 'text-[color:var(--ui-text-subtle)]',
  /** 操作主题强调，不能代替成功/警告/错误颜色。 */
  accentBar: 'bg-[var(--ui-action)]',
} as const;
