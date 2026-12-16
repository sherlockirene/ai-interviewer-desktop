// Storybook entry for the STT speech smoke test page.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { SttSpeechSmokePage } from '../pages/SttSpeechSmokePage';

const meta = {
  title: 'Renderer/D../pages/SttSpeechSmokePage',
  component: SttSpeechSmokePage,
  tags: ['autodocs'],
} satisfies Meta<typeof SttSpeechSmokePage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
