// 中文：主界面账户入口预览，复用正式会话侧栏、账户表单与设置页；仅操作虚构内存数据。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import {
  Anonymous as anonymous,
  AuthenticatedPro as authenticated,
} from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import type { AuthSessionSettingsSectionProps } from 'renderer/features/auth/ui/AuthSessionSettingsSection';
import { AuthSessionSettingsSection } from 'renderer/features/auth/ui/AuthSessionSettingsSection';
import { InterviewReplayDetail } from 'renderer/features/interview/ui';
import detail from 'renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayDetail.stories';
import replay from 'renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayList.stories';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import shortcuts from '../../shortcutSettings/__storybooks__/ShortcutSettingsPreview.stories';
import { SettingsAccountEntry } from '../SettingsAccountEntry';
import { WorkspaceStory } from './SettingsWorkspace.stories';
import workspace from './SettingsWorkspace.stories';
import rows from './SettingsWorkspaceRowsPreview.stories';
import './mainAccountEntryPreview.css';

/** 中文：预览初态参数，不连接真实账户状态或凭据。 */
interface MainAccountPreviewProps {
  /** 中文：展示的虚构账户投影。 */
  state: AuthSessionSettingsSectionProps['state'];
  /** 中文：初次展示是否展开账户。 */
  initialOpen?: boolean;
  /** 中文：独立展示原登录弹窗，不自动提交。 */
  initialLoginOpen?: boolean;
}

/** 中文：演示导航与账户操作仅更新内存，正式入口仍不启用。 */
function MainAccountPreview({
  state,
  initialOpen,
  initialLoginOpen,
}: MainAccountPreviewProps) {
  const [current, setCurrent] = useState(state);
  const location = useLocation();
  const navigate = useNavigate();
  const inSettings = location.pathname.endsWith('/settings');
  const auth: AuthSessionSettingsSectionProps = {
    state: current,
    onLoginPassword: async () => setCurrent(authenticated.args.state),
    onLogout: async () => setCurrent(anonymous.args.state),
    onRefresh: async () => {
      setCurrent(value => ({ ...value, isBusy: true }));
      await new Promise(resolve => setTimeout(resolve, 500));
      setCurrent(value => ({
        ...value,
        isBusy: false,
        session: { ...value.session, lastAuthAt: Date.now() },
      }));
    },
  };
  const entry = (
    <SettingsAccountEntry
      auth={auth}
      summary="plan"
      initialOpen={initialOpen}
      initialLoginOpen={initialLoginOpen}
      onOpenSettings={inSettings ? undefined : () => navigate('/main/settings')}
    />
  );
  return (
    <div className="main-account-preview">
      {inSettings ? (
        <WorkspaceStory
          {...workspace.args}
          knowledgeBases={rows.args.knowledgeBases}
          sttSessionMode="sentence_window_commit"
          initialSectionId="account"
          authPanel={
            <div className="settings-account-details">
              <AuthSessionSettingsSection {...auth} />
            </div>
          }
        />
      ) : (
        <div className="main-account-preview-layout">
          <InterviewReplayList {...replay.args} navItems={[]} footer={entry} />
          <main className="main-account-preview-detail">
            <InterviewReplayDetail {...detail.args} />
          </main>
        </div>
      )}
    </div>
  );
}

const meta = {
  title: 'Components/SettingsPage/MainAccountEntryPreview',
  component: MainAccountPreview,
  // 中文：沿用已有快捷键预览隔离接口及清理，不调用真实系统注册。
  beforeEach: shortcuts.beforeEach,
  decorators: [
    Story => (
      <MemoryRouter initialEntries={['/main']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: { layout: 'fullscreen' },
  args: { state: authenticated.args.state },
} satisfies Meta<typeof MainAccountPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Authenticated: Story = {};
export const AccountPanel: Story = { args: { initialOpen: true } };
export const Anonymous: Story = { args: { state: anonymous.args.state } };
export const LoginDialog: Story = {
  args: { state: anonymous.args.state, initialLoginOpen: true },
};
export const LoginPending: Story = {
  args: {
    initialLoginOpen: true,
    state: {
      ...anonymous.args.state,
      isBusy: true,
      session: { ...anonymous.args.state.session, status: 'authenticating' },
    },
  },
};
export const LoginFailure: Story = {
  args: {
    initialLoginOpen: true,
    state: {
      ...anonymous.args.state,
      guidance: {
        action: 'reauth',
        message: '登录失败，请检查账户信息后重试。',
      },
    },
  },
};
export const RefreshFailure: Story = {
  args: {
    initialOpen: true,
    state: {
      ...authenticated.args.state,
      guidance: { action: 'retry', message: '额度暂时无法刷新，请稍后重试。' },
    },
  },
};
