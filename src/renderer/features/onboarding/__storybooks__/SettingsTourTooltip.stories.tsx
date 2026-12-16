// 中文：使用真实浮层引擎展示设置引导及登录跳过确认，不连接外部服务。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Joyride } from 'react-joyride';
import { SettingsTourTooltip } from '../SettingsTourTooltip';
import { JOYRIDE_OPTIONS_SUB_TOUR, JOYRIDE_STYLES } from '../joyrideStyles';
import { TOUR_TEXT } from '../text/tourText';

/** 中文：预览只控制展示登录状态，不创建真实账户会话。 */
interface PreviewState {
  isLoginStep: boolean;
  isAuthenticated: boolean;
  /** 中文：复用正式浮层的验证锁定状态。 */
  isTransitionBlocked: boolean;
}
const meta = {
  title: 'Features/Onboarding/SettingsTourTooltip',
  args: { isLoginStep: false, isAuthenticated: true, isTransitionBlocked: false },
  render: (args: PreviewState) => (
    <div className="min-h-screen bg-zinc-900 p-20">
      <div
        id="settings-tour-preview-target"
        className="rounded-lg bg-zinc-800 p-6 text-zinc-200"
      >
        {args.isLoginStep
          ? TOUR_TEXT.settingsTour.serverLoginTitle
          : TOUR_TEXT.settingsTour.serverBillingTitle}
      </div>
      <Joyride
        run
        steps={[
          {
            target: '#settings-tour-preview-target',
            title: args.isLoginStep
              ? TOUR_TEXT.settingsTour.serverLoginTitle
              : TOUR_TEXT.settingsTour.serverBillingTitle,
            content: args.isLoginStep
              ? TOUR_TEXT.settingsTour.serverLoginDesc
              : TOUR_TEXT.settingsTour.serverBillingDesc,
            skipBeacon: true,
          },
        ]}
        options={JOYRIDE_OPTIONS_SUB_TOUR}
        styles={JOYRIDE_STYLES}
        tooltipComponent={props => (
          <SettingsTourTooltip
            {...props}
            {...args}
            totalSteps={1}
            onPrev={() => {}}
            onConfirmSkip={() => {}}
            onConfirmBack={() => {}}
          />
        )}
      />
    </div>
  ),
} satisfies Meta<PreviewState>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Billing: Story = {};
export const LoginWithSkipConfirmation: Story = {
  args: { isLoginStep: true, isAuthenticated: false },
};
export const CredentialValidationPending: Story = {
  args: { isTransitionBlocked: true },
};
