// Storybook showcase for the dev-only audio recording smoke page.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { AudioRecordingSmokePage } from '../pages/AudioRecordingSmokePage';

const meta = {
  title: 'Renderer/D../pages/AudioRecordingSmokePage',
  component: AudioRecordingSmokePage,
  decorators: [
    (Story) => {
      if (!window.App) {
        window.App = {
          logger: {
            debug: () => undefined,
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
          },
          dev: {
            getDefaultRecordingPath: () =>
              '/tmp/ai-interviewer-recording-demo.wav',
            openPath: async () => '',
          },
          audioDevices: {
            listInputDevices: async () => [
              {
                deviceId: 'demo-mic-1',
                label: 'Demo Microphone',
                kind: 'audioinput',
              },
            ],
          },
          audioRecording: {
            start: async () => undefined,
            stop: async () => undefined,
            getState: () => 'idle',
          },
        } as unknown as typeof window.App;
      }
      return <Story />;
    },
  ],
} satisfies Meta<typeof AudioRecordingSmokePage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {},
};
