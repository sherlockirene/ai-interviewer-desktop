// Storybook showcase for the dev-only OCR smoke page.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { OcrSmokePage } from '../pages/OcrSmokePage';

const demoPngBytes = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0,
  0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 12,
  73, 68, 65, 84, 8, 153, 99, 248, 15, 4, 0, 9, 251, 3, 253, 167,
  149, 129, 164, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

const meta = {
  title: 'Renderer/D../pages/OcrSmokePage',
  component: OcrSmokePage,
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
          ocr: {
            captureScreenshot: async () => ({
              image: demoPngBytes,
              format: 'image/png',
              width: 1,
              height: 1,
              source: 'system',
            }),
          },
        } as unknown as typeof window.App;
      }
      return <Story />;
    },
  ],
} satisfies Meta<typeof OcrSmokePage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {},
};
