import type { Meta, StoryObj } from '@storybook/react-vite';

import { AvatarCard } from '../avatarCard';
import testAvatar from 'renderer/shared/ui/StorybookExamples/assets/avatar.svg';
const meta = {
  title: 'Renderer/Components/UI/AvatarCard',
  component: AvatarCard,
  args: {
    className: '',
  },
} satisfies Meta<typeof AvatarCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    avatarUrl: testAvatar,
    name: 'test name',
  },
};
