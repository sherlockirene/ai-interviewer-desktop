// SettingsPage basic stories.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';
import type { AuthSessionViewState } from 'renderer/application/domain/auth/AuthSessionService';
import { AuthSessionSettingsSection } from 'renderer/features/auth';
import type { AppErrorCode } from 'shared/appError';
import { buildAiProviderRecord } from 'shared/providers';
import { SettingsPage } from '..';

const AUTH_BASE_STATE: AuthSessionViewState = {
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
};

const createAuthPanel = (state: AuthSessionViewState) => (
  <AuthSessionSettingsSection
    state={state}
    onLoginPassword={async () => undefined}
    onRefresh={async () => undefined}
    onLogout={async () => undefined}
  />
);

const meta = {
  title: 'Components/SettingsPage/FullPage',
  component: SettingsPage,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    activeAiProvider: null,
    availableAiProviders: [],
    providerLastValidatedAt: buildAiProviderRecord(() => null),
    sttAvailableProviders: ['macos'],
    sttLastValidatedAt: {
      macos: Date.now() - 3 * 60_000,
      openai: null,
      'tencent-asr': null,
    },
    sttAutoCommitSilenceMs: 900,
    sttAutoCommitMinChars: 6,
    questionFormatStrategy: 'basic',
    overlayOpacity: 85,
    alwaysOnTop: false,
    hotkeyHint: 'Shift + Cmd + O',
    aiRequestTimeoutMs: 2000,
    shortTermMemoryEnabled: false,
    shortTermMemoryCount: 3,
    longTermMemoryTopK: 3,
    knowledgeBases: [],
    systemPrompt: 'Default system prompt',
    onToggleLongTermMemory: () => undefined,
    onToggleAutoSend: () => undefined,
    onAiProviderChange: () => undefined,
    onSttProviderRemove: () => undefined,
    onSttAutoCommitSilenceMsChange: () => undefined,
    onSttAutoCommitMinCharsChange: () => undefined,
    onQuestionFormatStrategyChange: () => undefined,
    aiModelOptions: buildAiProviderRecord<string[]>(() => []),
    aiSelectedModels: buildAiProviderRecord<string>(() => ''),
    aiProviderErrors: buildAiProviderRecord<AppErrorCode | null>(() => null),
    onAiModelSelect: () => undefined,
    embeddingAvailableProviders: [],
    activeEmbeddingProvider: null,
    embeddingProviderLastValidatedAt: { ollama: null },
    embeddingModelOptions: { ollama: [] },
    embeddingSelectedModels: { ollama: '' },
    embeddingProviderErrors: { ollama: null },
    onEmbeddingModelSelect: () => undefined,
    onEmbeddingProviderChange: () => undefined,
    onAvailableProviderRemove: () => undefined,
    onOverlayOpacityChange: () => undefined,
    onToggleAlwaysOnTop: () => undefined,
    onAiRequestTimeoutMsChange: () => undefined,
    onToggleShortTermMemory: () => undefined,
    onShortTermMemoryCountChange: () => undefined,
    onLongTermMemoryTopKChange: () => undefined,
    onToggleKnowledgeBaseSearch: () => undefined,
    onRemoveKnowledgeBase: () => undefined,
    onUpdateKnowledgeBaseName: () => undefined,
    onImportKnowledgeBaseFiles: () => undefined,
    onSystemPromptChange: () => undefined,
    isEmbedded: true,
  },
} satisfies Meta<typeof SettingsPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const AuthAnonymous: Story = {
  args: {
    authPanel: createAuthPanel(AUTH_BASE_STATE),
  },
};

export const Authenticated: Story = {
  args: {
    authPanel: createAuthPanel({
      ...AUTH_BASE_STATE,
      session: {
        status: 'authenticated',
        userId: 'user_story_01',
        sessionId: 'session_story_01',
        deviceId: 'device_story_01',
        accessTokenExpiresAt: Date.now() + 30 * 60_000,
        lastAuthAt: Date.now() - 30_000,
      },
      profile: {
        userId: 'user_story_01',
        email: 'storybook@example.com',
        planId: 'free',
        isBanned: false,
        bannedAt: null,
        banReason: null,
        balance: 0,
        recentLedger: [],
      },
    }),
  },
};

export const AuthenticatedProBalance: Story = {
  args: {
    authPanel: createAuthPanel({
      ...AUTH_BASE_STATE,
      session: {
        status: 'authenticated',
        userId: 'user_story_pro',
        sessionId: 'session_story_pro',
        deviceId: 'device_story_pro',
        accessTokenExpiresAt: Date.now() + 45 * 60_000,
        lastAuthAt: Date.now() - 10_000,
      },
      profile: {
        userId: 'user_story_pro',
        email: 'pro@example.com',
        planId: 'pro_monthly',
        isBanned: false,
        bannedAt: null,
        banReason: null,
        balance: 128.3,
        recentLedger: [],
      },
    }),
  },
};

export const AuthenticatedMaxBalance: Story = {
  args: {
    authPanel: createAuthPanel({
      ...AUTH_BASE_STATE,
      session: {
        status: 'authenticated',
        userId: 'user_story_max',
        sessionId: 'session_story_max',
        deviceId: 'device_story_max',
        accessTokenExpiresAt: Date.now() + 60 * 60 * 1000,
        lastAuthAt: Date.now() - 5_000,
      },
      profile: {
        userId: 'user_story_max',
        email: 'max@example.com',
        planId: 'max_annual',
        isBanned: false,
        bannedAt: null,
        banReason: null,
        balance: 1024.8,
        recentLedger: [],
      },
    }),
  },
};

export const ExpiredSession: Story = {
  args: {
    authPanel: createAuthPanel({
      ...AUTH_BASE_STATE,
      session: {
        status: 'expired',
        userId: null,
        sessionId: null,
        deviceId: null,
        accessTokenExpiresAt: null,
        lastAuthAt: null,
      },
      error: {
        code: 'token_expired',
      },
      guidance: {
        action: 'reauth',
        message: 'Session expired. Please sign in again.',
      },
    }),
  },
};

export const BlockedSession: Story = {
  args: {
    authPanel: createAuthPanel({
      ...AUTH_BASE_STATE,
      session: {
        status: 'blocked',
        userId: null,
        sessionId: null,
        deviceId: null,
        accessTokenExpiresAt: null,
        lastAuthAt: null,
      },
      error: {
        code: 'user_banned',
      },
      guidance: {
        action: 'contact_support',
        message: 'This account or device is blocked. Contact support.',
      },
    }),
  },
};
