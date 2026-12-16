// Storybook stories for Account Session card states.
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { AuthSessionViewState } from 'renderer/application/domain/auth/AuthSessionService';
import { AuthSessionSettingsSection } from 'renderer/features/auth';
import { fn } from 'storybook/test';

const createAnonymousState = (): AuthSessionViewState => ({
  session: {
    status: 'anonymous',
    userId: null,
    sessionId: null,
    deviceId: null,
    accessTokenExpiresAt: null,
    lastAuthAt: null,
  },
  profile: null,
  isBusy: false,
  error: null,
  guidance: {
    action: 'none',
    message: null,
  },
});

const createAuthenticatedState = (input: {
  email: string;
  planId: string;
  balance: number;
}): AuthSessionViewState => ({
  session: {
    status: 'authenticated',
    userId: 'user_demo_01',
    sessionId: 'session_demo_01',
    deviceId: 'device_demo_01',
    accessTokenExpiresAt: Date.now() + 30 * 60 * 1000,
    lastAuthAt: Date.now() - 2 * 60 * 1000,
  },
  profile: {
    userId: 'user_demo_01',
    email: input.email,
    planId: input.planId,
    isBanned: false,
    bannedAt: null,
    banReason: null,
    balance: input.balance,
    recentLedger: [],
  },
  isBusy: false,
  error: null,
  guidance: {
    action: 'none',
    message: null,
  },
});

const meta = {
  title: 'Renderer/Components/AccountSessionCard',
  component: AuthSessionSettingsSection,
  args: {
    onLoginPassword: fn(),
    onRefresh: fn(),
    onLogout: fn(),
    onOpenRegistration: fn(),
  },
} satisfies Meta<typeof AuthSessionSettingsSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Anonymous: Story = {
  args: {
    state: createAnonymousState(),
  },
};

export const AuthenticatedFree: Story = {
  args: {
    state: createAuthenticatedState({
      email: 'free@example.com',
      planId: 'free',
      balance: 32.1,
    }),
  },
};

export const AuthenticatedPro: Story = {
  args: {
    state: createAuthenticatedState({
      email: 'pro@example.com',
      planId: 'pro_monthly',
      balance: 248.3,
    }),
  },
};

export const Loading: Story = {
  args: {
    state: {
      ...createAuthenticatedState({
        email: 'pro@example.com',
        planId: 'pro_monthly',
        balance: 248.3,
      }),
      session: {
        ...createAuthenticatedState({
          email: 'pro@example.com',
          planId: 'pro_monthly',
          balance: 248.3,
        }).session,
        status: 'refreshing',
      },
      isBusy: true,
    },
  },
};

export const ErrorState: Story = {
  args: {
    state: {
      ...createAnonymousState(),
      error: {
        code: 'token_invalid',
      },
      guidance: {
        action: 'reauth',
        message: 'Session is invalid. Please sign in again.',
      },
    },
  },
};

export const MaxTierSpotlight: Story = {
  args: {
    state: createAuthenticatedState({
      email: 'max@example.com',
      planId: 'max_annual',
      balance: 4096.25,
    }),
  },
};

export const CredentialSaveFailed: Story = {
  args: {
    state: {
      ...createAuthenticatedState({
        email: 'demo@example.com',
        planId: 'free',
        balance: 0,
      }),
      session: {
        ...createAuthenticatedState({
          email: 'demo@example.com',
          planId: 'free',
          balance: 0,
        }).session,
        credentialSaveFailed: true,
      },
    },
  },
};
