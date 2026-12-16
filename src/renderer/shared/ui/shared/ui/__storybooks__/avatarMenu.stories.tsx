import type { Meta, StoryObj } from '@storybook/react-vite';

import { AvatarMenu } from '../avatarMenu';

const meta = {
  title: 'Renderer/Components/UI/AvatarMenu',
  component: AvatarMenu,
} satisfies Meta<typeof AvatarMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    onSettings: () => {},
    onLogout: () => {}
  }
};