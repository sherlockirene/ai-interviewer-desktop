import type { Meta, StoryObj } from '@storybook/react-vite';

import { AlertTitle } from '../alert';

const meta = {
  title: 'Renderer/Components/UI/AlertTitle',
  component: AlertTitle,
} satisfies Meta<typeof AlertTitle>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {}
};