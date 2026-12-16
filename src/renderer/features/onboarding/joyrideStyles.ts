import type { Options, Styles } from 'react-joyride';

/** 引导浮层的中央主题角色与层级；颜色继承实际宿主，不固定深色。 */
export const JOYRIDE_OPTIONS: Partial<Options> = {
  primaryColor: 'var(--ui-action)',
  backgroundColor: 'var(--ui-surface-popover)',
  textColor: 'var(--ui-text-primary)',
  overlayColor: 'var(--ui-overlay)',
  arrowColor: 'var(--ui-surface-popover)',
  zIndex: 10000,
  skipScroll: true,
};

/** CSS style overrides for joyride tooltip and buttons */
export const JOYRIDE_STYLES: Partial<Styles> = {
  tooltip: {
    borderRadius: '12px',
    padding: '16px 20px',
    fontSize: 'var(--ui-font-size-14px)',
  },
  tooltipTitle: {
    fontSize: 'var(--ui-font-size-16px)',
    fontWeight: '600',
    marginBottom: '8px',
  },
  buttonPrimary: {
    backgroundColor: 'var(--ui-action)',
    color: 'var(--ui-action-foreground)',
    borderRadius: '8px',
    padding: '8px 16px',
    fontSize: 'var(--ui-font-size-13px)',
  },
  buttonSkip: {
    color: 'var(--ui-text-subtle)',
    fontSize: 'var(--ui-font-size-12px)',
  },
};

/** Higher zIndex for settings sub-tour to layer above settings modal */
export const JOYRIDE_OPTIONS_SUB_TOUR: Partial<Options> = {
  ...JOYRIDE_OPTIONS,
  zIndex: 10001,
};
