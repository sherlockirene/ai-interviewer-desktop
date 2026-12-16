// 中文：复用真实应用页面，单独提供通知动效演示控件。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { NotificationPopupFullApp } from './NotificationPopupFullApp';

const meta = {
  title: 'Experimental/通知弹窗/完整应用动效',
  component: NotificationPopupFullApp,
  parameters: { layout: 'fullscreen' },
  render: (_, context) => (
    <NotificationPopupFullApp
      key={context.globals.darkMode}
      themeMode={context.globals.darkMode === 'light' ? 'light' : 'dark'}
    />
  ),
} satisfies Meta<typeof NotificationPopupFullApp>;
export default meta;
export const FullApplication: StoryObj<typeof meta> = {
  name: '完整应用 · 弹窗动效',
};
