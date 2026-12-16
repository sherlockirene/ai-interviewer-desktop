import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import { normalizeSettingsNavigationTarget } from 'shared/settingsNavigationTarget';
import { NotificationHost } from '../NotificationHost';

const meta = {
  title: 'Renderer/Components/NotificationHost/Capability Settings Guidance',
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
} satisfies Meta<typeof NotificationHost>;

export default meta;

type Story = StoryObj<typeof meta>;

type GuidanceDemoProps = {
  /** 中文：消息要求定位的能力域。 */
  domain: 'embedding' | 'ocr';
  /** 中文：通知展示本次能力路由的资源来源。 */
  source: 'byok' | 'server' | 'local';
  /** 中文：通知中携带的 Provider；卡片不存在时演示回退到设置总览。 */
  providerId: string;
  /** 中文：模拟设置页中是否仍能找到目标 Provider 卡片。 */
  targetAvailable: boolean;
};

const CapabilitySettingsGuidanceDemo = ({
  domain,
  source,
  providerId,
  targetAvailable,
}: GuidanceDemoProps) => {
  const [destination, setDestination] = useState(
    '点击通知按钮查看设置跳转目标'
  );
  const message: NotificationMessage = {
    id: 'capability_settings_guidance',
    level: 'warning',
    code: 'provider_not_configured',
    reason: 'provider_not_configured',
    message: `${providerId} 的 ${domain === 'embedding' ? 'Embedding' : 'OCR'} 能力不可用，请检查对应设置。`,
    ttlMs: null,
    dedupeKey: 'capability_settings_guidance',
    createdAt: 1,
    capabilityContext: {
      domain,
      providerId,
      source,
    },
    action: {
      id: 'open_settings',
      label: '打开对应设置',
      settingsTarget: {
        section: 'provider',
        domain,
        providerId,
      },
    },
  };

  return (
    <div className="space-y-5 rounded-xl border border-border/60 bg-background p-6">
      <div className="relative h-44 overflow-hidden rounded-lg">
        <NotificationHost
          messages={[message]}
          isInterviewBusy={false}
          onDismiss={() => undefined}
          onAction={({ actionId }) => {
            if (actionId !== 'open_settings') return;
            const requestedTarget = message.action?.settingsTarget;
            const target =
              requestedTarget === undefined
                ? null
                : normalizeSettingsNavigationTarget(requestedTarget);
            if (!target || !targetAvailable) {
              setDestination('Provider 设置总览（目标卡片不可用时的回退位置）');
              return;
            }
            setDestination(
              `Provider 设置 → ${target.domain} → ${target.providerId}`
            );
          }}
          onPauseAutoDismiss={() => undefined}
          onResumeAutoDismiss={() => undefined}
        />
      </div>
      <div
        aria-live="polite"
        className="rounded-md bg-muted/50 px-4 py-3 text-sm"
      >
        <span className="font-medium">点击后的导航目标：</span> {destination}
      </div>
    </div>
  );
};

export const EmbeddingSettingsTarget: Story = {
  render: () => (
    <CapabilitySettingsGuidanceDemo
      domain="embedding"
      source="byok"
      providerId="aliyun"
      targetAvailable
    />
  ),
};

export const OcrTargetFallback: Story = {
  render: () => (
    <CapabilitySettingsGuidanceDemo
      domain="ocr"
      source="local"
      providerId="removed-ocr-provider"
      targetAvailable={false}
    />
  ),
};
