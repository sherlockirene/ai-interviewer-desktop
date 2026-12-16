import type { Meta, StoryObj } from '@storybook/react-vite';

import { AlertDescription } from '../alert';

const meta = {
  title: 'Renderer/Components/UI/AlertDescription',
  component: AlertDescription,
} satisfies Meta<typeof AlertDescription>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {}
};