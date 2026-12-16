// UI text constants for the Settings auth session section.
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';

const AUTH_SESSION_SETTINGS_TEXT_FALLBACK = {
  /** 中文：侧栏入口和伸缩账户面板的展示文案。 */
  entry: {
    account: 'Account',
    anonymous: 'Not signed in',
    loginHint: 'Sign in to use platform services',
    balance: 'Balance',
    close: 'Close account panel',
    settings: 'Settings',
    signInAccount: 'Sign in to your account',
  },
  heading: 'Account Session',
  description: 'Secure desktop session linked to backend authentication.',
  headerSummaryAnonymous: 'Sign in to enable desktop session sync.',
  headerSummaryAuthenticatedPrefix: 'Signed in as',
  statusBadgePrefix: 'Status',
  statusLabels: {
    anonymous: 'Anonymous',
    authenticating: 'Authenticating',
    authenticated: 'Authenticated',
    refreshing: 'Refreshing',
    expired: 'Expired',
    blocked: 'Blocked',
  },
  loadingStatusLabel: 'Syncing...',
  planCrestTitle: 'Membership',
  planCrestSubtitles: {
    free: 'Standard access',
    pro: 'Priority queue',
    max: 'Premium concierge',
  },
  planTierLabels: {
    free: 'Free',
    pro: 'Pro',
    max: 'Max',
  },
  lastSyncPrefix: 'Last sync',
  lastSyncFallback: 'Not synced yet',
  profileSummaryFallback: 'Signed in session',
  summary: {
    emailLabel: 'Email',
    balanceLabel: 'Wallet Balance',
    balanceHint: 'Available credits',
    trialAllowance: 'Trial credits',
    trialExpires: 'Expires',
    trialExpired: 'Expired',
    trialActive: 'Active',
    trialExpiringSoon: 'Expiring soon',
    profileFallback: 'Profile data is not available.',
  },
  actions: {
    refresh: 'Refresh',
    logout: 'Sign out',
    switchAccount: 'Switch account',
    cancelSwitch: 'Cancel switch',
    copy: 'Copy',
    copiedPrefix: 'Copied',
  },
  advanced: {
    title: 'Advanced session details',
    userIdLabel: 'User ID',
    sessionIdLabel: 'Session ID',
    deviceIdLabel: 'Device ID',
    expiresLabel: 'Expires',
  },
  loginForm: {
    title: 'Sign in',
    emailLabel: 'Email or trial account',
    emailPlaceholder: 'Enter email or trial account',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter password',
    showPassword: 'Show',
    hidePassword: 'Hide',
    rememberSessionLabel: 'Remember password',
    credentialSaveFailed:
      'Password could not be saved on this device. You are signed in; please check secure storage and try again.',
    removeFailed: 'Could not remove the saved account. Please try again.',
    rememberSessionHint:
      'Saves email and password encrypted on this device for next sign-in.',
    submitButton: 'Sign in',
    registerButton: 'Register',
    submitBusyLabel: 'Signing in...',
    requiredFieldsError: 'Email and password are required.',
    recentAccountsLabel: 'Recent accounts',
    recentAccountsEmpty: 'No recent accounts',
    lastUsedPrefix: 'Last used',
    removeAccount: 'Remove',
  },
  errorPrefix: 'Error',
  guidancePrefix: 'Next',
} as const;

export const AUTH_SESSION_SETTINGS_TEXT = createI18nTextProxy(
  'auth',
  'session',
  AUTH_SESSION_SETTINGS_TEXT_FALLBACK
);

/** Message names the account that will be replaced before credentials are saved. */
export const formatReplaceAccountPrompt = (email: string): string =>
  translateI18nText(
    'auth',
    'session.loginForm.replaceAccount',
    'Five accounts are already saved. Replace {{email}}? Cancel to keep the existing accounts.',
    { email }
  );
