// Storybook entry for the aggregated dev-only smoke test page.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { DevOnlyTestPage } from '../pages/DevOnlyTestPage';

const meta = {
  title: 'Renderer/D../pages/DevOnlyTestPage',
  component: DevOnlyTestPage,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof DevOnlyTestPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
