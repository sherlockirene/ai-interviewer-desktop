// Storybook stories for NotificationHost display policies and states.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import { NotificationHost } from '../NotificationHost';

const createMessage = (
  patch: Partial<NotificationMessage>
): NotificationMessage => ({
  id: 'message_1',
  level: 'info',
  code: 'retryable',
  message: '请求失败，请稍后重试。',
  ttlMs: 3_000,
  dedupeKey: 'message_1',
  createdAt: Date.now(),
  ...patch,
});

const meta = {
  title: 'Renderer/Components/NotificationHost/NotificationHost',
  component: NotificationHost,
  tags: ['autodocs'],
  args: {
    messages: [],
    isInterviewBusy: false,
    onDismiss: () => undefined,
    onAction: () => undefined,
    onPauseAutoDismiss: () => undefined,
    onResumeAutoDismiss: () => undefined,
  },
  decorators: [
    Story => (
      <div className="relative h-[560px] w-full overflow-hidden rounded-xl border border-border/60 bg-background">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NotificationHost>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Normal: Story = {
  args: {
    messages: [],
  },
};

export const Processing: Story = {
  args: {
    isInterviewBusy: true,
    messages: [
      createMessage({
        id: 'processing_info',
        level: 'info',
        message: '后台处理中，请稍候。',
        code: 'processing',
        dedupeKey: 'processing_info',
        createdAt: 2,
      }),
    ],
  },
};

export const ErrorState: Story = {
  args: {
    messages: [
      createMessage({
        id: 'rate_limited',
        level: 'warning',
        code: 'rate_limited',
        message: '达到pro套餐的调用频率限制，12秒后重试。',
        dedupeKey: 'rate_limited',
        createdAt: 10,
        ttlMs: 5_000,
        action: {
          id: 'retry',
          label: '稍后重试',
        },
      }),
    ],
  },
};

export const SettledSuccess: Story = {
  args: {
    messages: [
      createMessage({
        id: 'usage_settled',
        level: 'success',
        code: 'usage_settled',
        message: '本次请求已完成结算。',
        dedupeKey: 'usage_settled',
        createdAt: 12,
        ttlMs: 3_500,
      }),
    ],
  },
};

export const PendingReconcile: Story = {
  args: {
    messages: [
      createMessage({
        id: 'usage_settle_pending',
        level: 'warning',
        code: 'usage_settle_pending',
        message: '本次调用已预扣，结算上报待重试，请保持网络连接。',
        dedupeKey: 'usage_settle_pending',
        createdAt: 14,
        ttlMs: null,
        action: {
          id: 'retry',
          label: '稍后重试',
        },
      }),
    ],
  },
};

export const ReconcilePending: Story = {
  args: {
    messages: [
      createMessage({
        id: 'usage_reconcile_pending',
        level: 'warning',
        code: 'usage_reconcile_pending',
        reason: 'usage_reconcile_pending',
        message: '有 2 笔计费结果待对账，系统将在后续自动继续补报。',
        dedupeKey: 'usage_reconcile_pending',
        createdAt: 15,
        ttlMs: null,
      }),
    ],
  },
};

export const CancelUnconfirmed: Story = {
  args: {
    messages: [
      createMessage({
        id: 'usage_cancel_unconfirmed',
        level: 'warning',
        code: 'usage_cancel_unconfirmed',
        message: '已取消本次请求，是否生效以服务商返回为准。',
        dedupeKey: 'usage_cancel_unconfirmed',
        createdAt: 16,
        ttlMs: 4_000,
      }),
    ],
  },
};

export const Fatal: Story = {
  args: {
    messages: [
      createMessage({
        id: 'fatal_banned',
        level: 'fatal',
        code: 'access_blocked',
        message: '账号或设备已被限制，请联系支持。',
        ttlMs: null,
        dedupeKey: 'fatal_banned',
        createdAt: 20,
        action: {
          id: 'contact_support',
          label: '联系支持',
        },
      }),
    ],
  },
};

export const AuthRequired: Story = {
  args: {
    messages: [
      createMessage({
        id: 'auth_required',
        level: 'warning',
        code: 'permission_denied',
        reason: 'auth_required',
        message: '请先登录后再生成答案。',
        ttlMs: null,
        dedupeKey: 'auth_required',
        createdAt: 30,
        action: {
          id: 'go_login',
          label: '去登录',
        },
      }),
    ],
  },
};

export const ReauthRequired: Story = {
  args: {
    messages: [
      createMessage({
        id: 'reauth_required',
        level: 'warning',
        code: 'session_invalid',
        message: '登录状态已失效，请重新登录。',
        ttlMs: null,
        dedupeKey: 'reauth_required',
        createdAt: 31,
        action: {
          id: 'go_login',
          label: '重新登录',
        },
      }),
    ],
  },
};

export const ExpiredCode: Story = {
  args: {
    messages: [
      createMessage({
        id: 'expired_code',
        level: 'warning',
        code: 'expired_code',
        message: '登录验证码已过期，请重新获取后再登录。',
        ttlMs: null,
        dedupeKey: 'expired_code',
        createdAt: 31,
        action: {
          id: 'go_login',
          label: '重新登录',
        },
      }),
    ],
  },
};

export const ProviderNotConfigured: Story = {
  args: {
    messages: [
      createMessage({
        id: 'provider_not_configured',
        level: 'warning',
        code: 'provider_not_configured',
        message: 'AI Provider 未配置，请前往设置完成配置。',
        ttlMs: null,
        dedupeKey: 'provider_not_configured',
        createdAt: 32,
        action: {
          id: 'open_settings',
          label: '打开设置',
        },
      }),
    ],
  },
};

export const CapabilitySettingsGuidance: Story = {
  args: {
    messages: [
      createMessage({
        id: 'capability_settings_guidance',
        level: 'warning',
        code: 'provider_not_configured',
        reason: 'model_missing',
        message:
          '阿里云 DashScope 的 AI 配置不可用，请在设置中检查当前模型和凭据。',
        ttlMs: null,
        dedupeKey: 'capability_settings_guidance',
        createdAt: 33,
        capabilityContext: {
          domain: 'ai',
          providerId: 'aliyun',
          providerDisplayName: '阿里云 DashScope',
          serviceId: 'llm',
          source: 'byok',
          normalizedReason: 'model_missing',
        },
        action: {
          id: 'open_settings',
          label: '打开对应设置',
          settingsTarget: {
            section: 'provider',
            domain: 'ai',
            providerId: 'aliyun',
          },
        },
      }),
    ],
  },
};

export const PurchaseRequired: Story = {
  args: {
    messages: [
      createMessage({
        id: 'purchase_required',
        level: 'warning',
        code: 'insufficient_balance',
        reason: 'insufficient_balance',
        message: '余额不足，请前往购买页完成充值后重试。',
        ttlMs: null,
        dedupeKey: 'purchase_required',
        createdAt: 32,
        action: {
          id: 'open_web_purchase',
          label: '去充值',
        },
      }),
    ],
  },
};

export const RetryableNetwork: Story = {
  args: {
    messages: [
      createMessage({
        id: 'retryable_network',
        level: 'info',
        code: 'retryable',
        message: '请求失败，请稍后重试。',
        ttlMs: 3_500,
        dedupeKey: 'retryable_network',
        createdAt: 33,
        action: {
          id: 'retry',
          label: '重试',
        },
      }),
    ],
  },
};

export const SettleInsufficientBalance: Story = {
  args: {
    messages: [
      createMessage({
        id: 'settle_insufficient_balance',
        level: 'warning',
        code: 'settle_insufficient_balance',
        reason: 'settle_insufficient_balance',
        message: '结算扣费失败，余额不足，请充值后重试。',
        ttlMs: null,
        dedupeKey: 'settle_insufficient_balance',
        createdAt: 34,
        action: {
          id: 'open_web_purchase',
          label: '去充值',
        },
      }),
    ],
  },
};

export const IdempotencyConflict: Story = {
  args: {
    messages: [
      createMessage({
        id: 'idempotency_conflict',
        level: 'warning',
        code: 'idempotency_conflict',
        reason: 'idempotency_conflict',
        message: '请求状态冲突，请刷新后重试。',
        ttlMs: null,
        dedupeKey: 'idempotency_conflict',
        createdAt: 35,
        action: {
          id: 'retry',
          label: '重试',
        },
      }),
    ],
  },
};

export const UsageIntentExpired: Story = {
  args: {
    messages: [
      createMessage({
        id: 'usage_intent_expired',
        level: 'warning',
        code: 'usage_intent_expired',
        reason: 'usage_intent_expired',
        message: '请求已过期，请重新发起。',
        ttlMs: null,
        dedupeKey: 'usage_intent_expired',
        createdAt: 36,
        action: {
          id: 'retry',
          label: '重试',
        },
      }),
    ],
  },
};

export const FatalUnknown: Story = {
  args: {
    messages: [
      createMessage({
        id: 'fatal_unknown',
        level: 'error',
        code: 'fatal_unknown',
        message: '发生未知错误，请稍后重试或联系支持。',
        ttlMs: null,
        dedupeKey: 'fatal_unknown',
        createdAt: 34,
        action: {
          id: 'contact_support',
          label: '联系支持',
        },
      }),
    ],
  },
};

/** 可操作的多条常驻提醒，便于验收展开、动作和单条关闭。 */
export const InteractiveStack: Story = {
  render: args => {
    const [messages, setMessages] = useState([
      createMessage({
        id: 'model',
        level: 'error',
        ttlMs: null,
        message: '大语言模型配置不可用，请在设置中检查所选服务、模型或凭据。',
        action: { id: 'open_settings', label: '打开设置' },
      }),
      createMessage({
        id: 'embedding',
        level: 'warning',
        ttlMs: null,
        message: '向量模型暂时不可用，请检查服务连接。',
      }),
      createMessage({
        id: 'network',
        level: 'warning',
        ttlMs: null,
        message: '网络连接暂时不稳定，请稍后重试。',
      }),
    ]);
    return (
      <NotificationHost
        {...args}
        messages={messages}
        onDismiss={id =>
          setMessages(items => items.filter(item => item.id !== id))
        }
      />
    );
  },
};
