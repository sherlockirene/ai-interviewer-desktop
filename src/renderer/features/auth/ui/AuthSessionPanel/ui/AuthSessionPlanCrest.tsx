// Plan crest badge for tier-specific account identity.
import {
  Sparkle,
  Crown,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';
import type { PlanTier } from '../model/authSessionUiModel';

/** 套餐呈现参数仅控制外观，不参与授权或计费判断。 */
type PlanCrestStyle = {
  icon?: LucideIcon;
  iconKind: 'orb' | 'icon';
  iconClassName: string;
  orbOuterClassName?: string;
  orbInnerClassName?: string;
  container: string;
  title: string;
  subtitle: string;
  glow?: string;
};

const PLAN_CREST_STYLE: Record<PlanTier, PlanCrestStyle> = {
  free: {
    iconKind: 'icon',
    icon: Sparkle,
    iconClassName: 'text-[color:var(--ui-plan-tone)]',
    container: 'border border-[color:var(--ui-plan-border)] bg-[var(--ui-plan-surface)]',
    title: 'text-[color:var(--ui-plan-tone)]',
    subtitle: 'text-muted-foreground',
  },
  pro: {
    iconKind: 'icon',
    icon: Sparkles,
    iconClassName: 'text-[color:var(--ui-plan-tone)]',
    container: 'border border-[color:var(--ui-plan-border)] bg-[var(--ui-plan-surface)]',
    title: 'text-[color:var(--ui-plan-tone)]',
    subtitle: 'text-muted-foreground',
  },
  max: {
    iconKind: 'icon',
    icon: Crown,
    iconClassName: 'text-[color:var(--ui-plan-tone)]',
    container: 'border border-[color:var(--ui-plan-border)] bg-[var(--ui-plan-surface)]',
    title: 'text-[color:var(--ui-plan-tone)]',
    subtitle: 'text-muted-foreground',
    glow: '',
  },
};

export type AuthSessionPlanCrestProps = {
  /** 套餐身份用于选择图标与中央配色。 */
  tier: PlanTier;
};

/**
 * Renders plan identity block with tier icon, name, and short benefits subtitle.
 */
export const AuthSessionPlanCrest = ({ tier }: AuthSessionPlanCrestProps) => {
  const style = PLAN_CREST_STYLE[tier];
  const Icon = style.icon;
  const label = AUTH_SESSION_SETTINGS_TEXT.planTierLabels[tier];
  const subtitle = AUTH_SESSION_SETTINGS_TEXT.planCrestSubtitles[tier];

  return (
    <div
      data-plan-tier={tier}
      className={`min-w-[128px] rounded-xl px-3 py-2 ${style.container} ${style.glow ?? ''}`}
    >
      <p className="text-[length:var(--ui-font-size-10px)] uppercase tracking-[0.12em] text-[color:var(--ui-text-subtle)]">
        {AUTH_SESSION_SETTINGS_TEXT.planCrestTitle}
      </p>
      <div className="mt-1 flex items-center gap-1.5">
        {style.iconKind === 'orb' ? (
          <span
            className={`relative flex h-4 w-4 items-center justify-center rounded-full ${style.orbOuterClassName ?? ''}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${style.orbInnerClassName ?? ''}`}
            />
          </span>
        ) : Icon ? (
          <Icon className={`h-3.5 w-3.5 ${style.iconClassName}`} />
        ) : null}
        <span className={`text-xs font-semibold ${style.title}`}>{label}</span>
      </div>
      <p className={`mt-0.5 text-[length:var(--ui-font-size-11px)] ${style.subtitle}`}>{subtitle}</p>
    </div>
  );
};
