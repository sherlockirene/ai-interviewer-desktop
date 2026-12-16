// Capsule badge for plan tier icon and label in auth session header.
import freeStarPng from
  'renderer/features/auth/ui/AuthSessionPanel/assets/premium-icons/free_star.png';
import maxCrownPng from
  'renderer/features/auth/ui/AuthSessionPanel/assets/premium-icons/max_crown.png';
import proSunPng from
  'renderer/features/auth/ui/AuthSessionPanel/assets/premium-icons/pro_sun.png';
import type { PlanTier } from '../model/authSessionUiModel';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';

export type AuthSessionPlanBadgeProps = {
  /** 套餐身份用于选择图标与中央配色。 */
  tier: PlanTier;
};

/** 套餐呈现参数仅控制外观，不参与授权或计费判断。 */
type PlanBadgeStyle = {
  capsuleClassName: string;
  textClassName: string;
  iconGlowClassName: string;
  capsuleGlowClassName: string;
  textShadow: string;
  iconSrc: string;
};

const PLAN_BADGE_STYLE: Record<PlanTier, PlanBadgeStyle> = {
  free: {
    capsuleClassName: 'border border-[color:var(--ui-plan-border)] bg-[var(--ui-plan-surface)]',
    textClassName: 'text-[color:var(--ui-plan-tone)]',
    iconGlowClassName: '',
    capsuleGlowClassName: '',
    textShadow: 'none',
    iconSrc: freeStarPng,
  },
  pro: {
    capsuleClassName: 'border border-[color:var(--ui-plan-border)] bg-[var(--ui-plan-surface)]',
    textClassName: 'text-[color:var(--ui-plan-tone)]',
    iconGlowClassName: '',
    capsuleGlowClassName: '',
    textShadow: 'none',
    iconSrc: proSunPng,
  },
  max: {
    capsuleClassName: 'border border-[color:var(--ui-plan-border)] bg-[var(--ui-plan-surface)]',
    textClassName: 'text-[color:var(--ui-plan-tone)]',
    iconGlowClassName: '',
    capsuleGlowClassName: '',
    textShadow: 'none',
    iconSrc: maxCrownPng,
  },
};

/**
 * Renders tier capsule in fixed spec:
 * text 20px/600, icon 30px, gap 1px.
 */
export const AuthSessionPlanBadge = ({
  tier,
}: AuthSessionPlanBadgeProps) => {
  const style = PLAN_BADGE_STYLE[tier];
  const label = AUTH_SESSION_SETTINGS_TEXT.planTierLabels[tier];

  return (
    <div
      className={[
        'inline-flex items-center rounded-full px-2 py-1',
        'backdrop-blur-[2px] transition-colors',
        style.capsuleClassName,
        style.capsuleGlowClassName,
      ].join(' ')}
      data-testid="auth-plan-badge"
      data-plan-tier={tier}
    >
      <img
        alt={`${label} tier`}
        className={[
          'h-6.5 w-6.5 object-contain',
          style.iconGlowClassName,
        ].join(' ')}
        src={style.iconSrc}
      />
      <span
        className={[
          'ml-0.5 text-m  leading-none tracking-tight',
          style.textClassName,
        ].join(' ')}
        style={{ textShadow: style.textShadow }}
      >
        {label}
      </span>
    </div>
  );
};
