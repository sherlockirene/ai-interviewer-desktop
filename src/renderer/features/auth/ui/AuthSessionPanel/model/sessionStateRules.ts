import type { AuthSessionViewState } from 'renderer/application/domain/auth/AuthSessionService';
// State rules for auth session settings UI model decisions.
import type { AuthSessionStatus } from 'shared/auth/types';

export type PlanTier = 'free' | 'pro' | 'max';
export type GuidanceTone = 'default' | 'reauth' | 'support';

export const shouldShowLoginForm = (
  sessionStatus: AuthSessionStatus,
  switchAccountMode: boolean
): boolean =>
  sessionStatus === 'anonymous' ||
  // 中文：首次登录进行中仍展示原表单，由 isBusy 禁用控件，避免切成账户操作区。
  sessionStatus === 'authenticating' ||
  sessionStatus === 'expired' ||
  switchAccountMode;

export const normalizePlanTier = (planId: string): PlanTier => {
  const normalized = planId.toLowerCase();
  if (
    normalized.includes('max') ||
    normalized.includes('enterprise') ||
    normalized.includes('vip')
  ) {
    return 'max';
  }
  if (
    normalized.includes('pro') ||
    normalized.includes('plus') ||
    normalized.includes('team')
  ) {
    return 'pro';
  }
  return 'free';
};

export const resolveGuidanceTone = (
  action: AuthSessionViewState['guidance']['action']
): GuidanceTone => {
  if (action === 'contact_support') {
    return 'support';
  }
  if (action === 'reauth') {
    return 'reauth';
  }
  return 'default';
};

export const resolvePlanTier = (state: AuthSessionViewState): PlanTier => {
  if (!state.profile) {
    return 'free';
  }
  return normalizePlanTier(state.profile.planId);
};
