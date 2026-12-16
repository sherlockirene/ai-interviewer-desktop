// 中文：入口与表单视觉验收，复用正式组件，只模拟内存中的账户/凭据结果。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { userEvent, within } from 'storybook/test';
import {
  Anonymous,
  AuthenticatedPro,
} from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import { AuthSessionSettingsSection } from 'renderer/features/auth';
import type { SettingsPageProps } from '../types/SettingsPage.types';
import { WorkspaceStory } from './SettingsWorkspace.stories';
import workspace from './SettingsWorkspace.stories';

/** 中文：仅描述视觉场景，不包含真实凭据或后台连接信息。 */
interface EntryFormPolishProps {
  /** 中文：预览初始分类。 */
  section?: 'general' | 'provider';
  /** 中文：初始账户投影。 */
  authenticated?: boolean;
  /** 中文：直接呈现登录或账户面板。 */
  accountOpen?: boolean;
  /** 中文：展示预设的登录中/失败状态。 */
  loginState?: 'idle' | 'pending' | 'failure';
  /** 中文：新增表单初始 Provider，不含密钥。 */
  provider?: SettingsPageProps['byokAddProvider'];
  /** 中文：展示预设的验证中/失败状态。 */
  validationState?: SettingsPageProps['byokAddStatus'];
}

function EntryFormPolishStory({
  section = 'general',
  authenticated = false,
  accountOpen = false,
  loginState = 'idle',
  provider = 'openai',
  validationState = 'idle',
}: EntryFormPolishProps) {
  const [signedIn, setSignedIn] = useState(authenticated);
  const [draft, setDraft] = useState({
    provider,
    label: '',
    fields: {} as NonNullable<SettingsPageProps['byokAddFieldValues']>,
    status: validationState,
    error:
      validationState === 'error'
        ? '演示：验证失败，请检查凭据后重试。'
        : (null as string | null),
  });
  const source = signedIn ? AuthenticatedPro.args : Anonymous.args;
  const auth = {
    ...source,
    state: {
      ...source.state,
      ...(loginState === 'pending'
        ? {
            isBusy: true,
            session: {
              ...source.state.session,
              status: 'authenticating' as const,
            },
          }
        : {}),
      ...(loginState === 'failure'
        ? {
            guidance: {
              action: 'reauth' as const,
              message: '演示：登录失败，请检查邮箱和密码。',
            },
          }
        : {}),
    },
    onLoginPassword: async () => setSignedIn(true),
    onRefresh: () => undefined,
    onLogout: () => setSignedIn(false),
  };
  return (
    <div data-modal-mount>
      <WorkspaceStory
        {...workspace.args}
        initialSectionId={accountOpen ? 'account' : section}
        authPanel={
          <div className="settings-account-details">
            <AuthSessionSettingsSection {...auth} />
          </div>
        }
        byokAddProvider={draft.provider}
        byokAddLabel={draft.label}
        byokAddFieldValues={draft.fields}
        byokAddStatus={draft.status}
        byokAddErrorMessage={draft.error}
        onByokAddProviderChange={provider =>
          setDraft(current => ({
            ...current,
            provider,
            fields: {},
            status: 'idle',
            error: null,
          }))
        }
        onByokAddLabelChange={label =>
          setDraft(current => ({ ...current, label }))
        }
        onByokAddFieldValueChange={(key, value) =>
          setDraft(current => ({
            ...current,
            fields: { ...current.fields, [key]: value },
          }))
        }
        onByokAddCancel={() =>
          setDraft(current => ({
            ...current,
            fields: {},
            label: '',
            status: 'idle',
            error: null,
          }))
        }
        onByokAddSubmit={() =>
          setDraft(current => ({
            ...current,
            status: Object.values(current.fields).some(Boolean)
              ? 'success'
              : 'error',
            error: Object.values(current.fields).some(Boolean)
              ? null
              : '演示：请填写凭据后再验证。',
          }))
        }
      />
    </div>
  );
}

const meta = {
  title: 'Components/SettingsPage/EntryFormPolish',
  component: EntryFormPolishStory,
  parameters: { layout: 'fullscreen' },
  decorators: [
    Story => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof EntryFormPolishStory>;
export default meta;
type Story = StoryObj<typeof meta>;
const openAdd: Story['play'] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByTestId('byok-add-toggle'));
};
export const General: Story = {};
export const Login: Story = { args: { accountOpen: true } };
export const LoginPending: Story = {
  args: { accountOpen: true, loginState: 'pending' },
};
export const LoginFailure: Story = {
  args: { accountOpen: true, loginState: 'failure' },
};
export const Account: Story = {
  args: { authenticated: true, accountOpen: true },
};
export const AiServices: Story = { args: { section: 'provider' } };
export const AddOpenAi: Story = { ...AiServices, play: openAdd };
export const AddTencent: Story = {
  args: { section: 'provider', provider: 'tencent-asr' },
  play: openAdd,
};
export const AddOllama: Story = {
  args: { section: 'provider', provider: 'ollama' },
  play: openAdd,
};
export const ValidationPending: Story = {
  args: { section: 'provider', validationState: 'validating' },
  play: openAdd,
};
export const ValidationFailure: Story = {
  args: { section: 'provider', validationState: 'error' },
  play: openAdd,
};
