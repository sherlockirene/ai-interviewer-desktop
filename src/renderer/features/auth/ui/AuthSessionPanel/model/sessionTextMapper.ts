// Text/style mapping tokens for auth session settings UI model.
import type { AuthSessionStatus } from 'shared/auth/types';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';
import type { GuidanceTone, PlanTier } from './sessionStateRules';

export type TierFrameStyle = {
  outer: string;
  inner: string;
  showCornerGlow?: boolean;
};

export type WalletSpotlightStyle = {
  container: string;
  rail: string;
  value: string;
};

export type EdgeGlowStyle = {
  topLine: string;
  bottomLine: string;
  topGlow: string;
  bottomGlow: string;
};

export const AUTH_SESSION_TOKENS = {
  sectionTitle: 'text-xs font-semibold uppercase tracking-wide text-muted-foreground',
  sectionDescription: 'mt-1 text-xs text-muted-foreground',
  cardSurface:
    'bg-[var(--ui-surface-card)] ring-1 ring-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]',
  cardBorder: 'border-[var(--ui-border)]',
  sectionSurface: 'bg-[var(--ui-surface-input)]',
  sectionBorder: 'border-[var(--ui-border)]',
  textPrimary: 'text-[color:var(--ui-text-primary)]',
  textSecondary: 'text-[color:var(--ui-text-secondary)]',
  textMuted: 'text-[color:var(--ui-text-secondary)]',
  textSubtle: 'text-[color:var(--ui-text-subtle)]',
  focusRing:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)]',
} as const;

export const STATUS_CLASS_NAMES: Record<AuthSessionStatus, string> = {
  anonymous: 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-foreground',
  authenticating: 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
  authenticated: 'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]',
  refreshing: 'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]',
  expired: 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
  blocked: 'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[color:var(--ui-status-error)]',
};

export const STATUS_IDENTITY_CLASS_NAMES: Record<AuthSessionStatus, string> = {
  anonymous: 'bg-[var(--ui-surface-raised)] text-foreground',
  authenticating: 'bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
  authenticated: 'bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]',
  refreshing: 'bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]',
  expired: 'bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
  blocked: 'bg-[var(--ui-status-error-surface)] text-[color:var(--ui-status-error)]',
};

export const GUIDANCE_CLASS_NAMES: Record<GuidanceTone, string> = {
  default: 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[color:var(--ui-status-info)]',
  reauth: 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
  support: 'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[color:var(--ui-status-error)]',
};

export const TIER_FRAME_STYLE: Record<PlanTier, TierFrameStyle> = {
  free: {
    outer: 'rounded-xl',
    inner: 'p-5',
  },
  pro: {
    outer: 'rounded-xl',
    inner: 'p-5',
  },
  max: {
    outer: 'rounded-xl',
    inner: 'p-5',
  },
};

export const EDGE_GLOW_STYLE: Record<PlanTier, EdgeGlowStyle | null> = {
  free: null,
  pro: null,
  max: null,
};

export const WALLET_SPOTLIGHT_STYLE: Record<PlanTier, WalletSpotlightStyle> = {
  free: {
    container: 'rounded-lg bg-[var(--ui-surface-input)] ring-1 ring-[var(--ui-border)] px-4 py-3',
    rail: 'hidden',
    value: 'text-foreground',
  },
  pro: {
    container: 'rounded-lg bg-[var(--ui-surface-input)] ring-1 ring-[var(--ui-border)] px-4 py-3',
    rail: 'hidden',
    value: 'text-foreground',
  },
  max: {
    container: 'rounded-lg bg-[var(--ui-surface-input)] ring-1 ring-[var(--ui-border)] px-4 py-3',
    rail: 'hidden',
    value: 'text-foreground',
  },
};

export const buildCopySuccessMessage = (label: string): string =>
  `${AUTH_SESSION_SETTINGS_TEXT.actions.copiedPrefix} ${label}`;
