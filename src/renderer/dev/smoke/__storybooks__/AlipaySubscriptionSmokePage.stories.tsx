/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：本机订阅沙箱验收页的开发 Storybook 演示。 */
import type { Meta, StoryObj } from '@storybook/react-vite';

import { AlipaySubscriptionSmokePage } from '../pages/AlipaySubscriptionSmokePage';

const meta = {
  title: 'Renderer/Dev Smoke/Alipay Subscription',
  component: AlipaySubscriptionSmokePage,
  decorators: [
    Story => {
      if (!window.App) {
        window.App = {
          auth: {
            getSessionSnapshot: async () => ({
              status: 'authenticated',
              userId: 'local-sandbox-user',
              sessionId: 'storybook-session',
              deviceId: 'storybook-device',
              accessTokenExpiresAt: null,
              lastAuthAt: Date.now(),
            }),
            loginPassword: async () => ({
              status: 'authenticated',
              userId: 'local-sandbox-user',
              sessionId: 'storybook-session',
              deviceId: 'storybook-device',
              accessTokenExpiresAt: null,
              lastAuthAt: Date.now(),
            }),
            logout: async () => ({ ok: true }),
          },
          alipaySubscriptionTest: {
            getMine: async () => ({
              subscription: null,
              pendingCheckout: null,
            }),
            createCheckout: async () => ({
              checkoutId: 'storybook-checkout',
              subscriptionId: 'storybook-subscription',
              checkoutUrl: 'https://sandbox.example/checkout',
              planId: 'free',
              amountCents: 9900,
              points: 9900,
              expiresAt: new Date(Date.now() + 60_000).toISOString(),
            }),
            cancelAtPeriodEnd: async (subscriptionId: string) => ({
              subscriptionId,
              cancelAtPeriodEnd: true,
            }),
          },
          external: { openExternal: async () => undefined },
        } as unknown as typeof window.App;
      }
      return <Story />;
    },
  ],
} satisfies Meta<typeof AlipaySubscriptionSmokePage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = { args: {} };
