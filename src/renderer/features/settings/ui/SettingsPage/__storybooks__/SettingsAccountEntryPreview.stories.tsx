// 中文：展示正式主侧栏共用的账户入口；所有账户数据虚构，回调不调用鉴权接口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';
import {
  Anonymous as anonymous,
  AuthenticatedPro as authenticated,
  Loading as refreshing,
} from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { userEvent, within } from 'storybook/test';
import { SettingsAccountEntry } from '../SettingsAccountEntry';

/** 中文：明确隔离所有账户请求，Story 参数不继承真实服务回调。 */
const callbacks = {
  onLoginPassword: () => undefined,
  onRefresh: () => undefined,
  onLogout: () => undefined,
};
const anonymousAuth = { ...anonymous.args, ...callbacks };
const authenticatedAuth = { ...authenticated.args, ...callbacks };

const meta = {
  title: 'Components/SettingsPage/AccountEntryPreview',
  component: SettingsAccountEntry,
  render: args => (
    <div style={{ position: 'absolute', bottom: 24, left: 24, width: 224 }}>
      <SettingsAccountEntry {...args} summary="plan" />
    </div>
  ),
  decorators: [
    Story => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: { layout: 'fullscreen' },
  args: { auth: anonymousAuth },
  beforeEach: () => {
    // 中文：演示记住登录的开关不应污染后续 Story。
    const rememberAuthSession = useSettingsStore.getState().rememberAuthSession;
    return () => useSettingsStore.setState({ rememberAuthSession });
  },
} satisfies Meta<typeof SettingsAccountEntry>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Anonymous: Story = {};
export const LoginDialog: Story = { args: { initialLoginOpen: true } };
export const LoginPending: Story = {
  args: {
    initialLoginOpen: true,
    auth: {
      ...anonymousAuth,
      state: {
        ...anonymous.args.state,
        session: { ...anonymous.args.state.session, status: 'authenticating' },
        isBusy: true,
      },
      initialLoginInput: { email: 'demo@example.com', password: 'demo-only' },
    },
  },
};
export const LoginFailure: Story = {
  args: {
    initialLoginOpen: true,
    auth: {
      ...anonymousAuth,
      state: {
        ...anonymous.args.state,
        guidance: { action: 'reauth', message: '登录会话已失效，请重新登录。' },
      },
    },
  },
};
export const Authenticated: Story = { args: { auth: authenticatedAuth } };
export const AccountPanel: Story = {
  args: { auth: authenticatedAuth, initialOpen: true },
};
export const Refreshing: Story = {
  args: { auth: { ...refreshing.args, ...callbacks }, initialOpen: true },
};
export const SwitchingAccount: Story = {
  ...AccountPanel,
  play: async ({ canvasElement }) => {
    // 中文：进入切换使用正式按钮，不再维护第二份表单状态。
    await userEvent.click(
      within(canvasElement).getByTestId('auth-switch-account-button')
    );
  },
};
