// Storybook states for the shared renderer image preview.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';

import { ImageLightbox } from '../ImageLightbox';
import { ImageViewport } from '../ImageViewport';

function createSvgImage(width: number, height: number, label: string) {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`,
    '<rect width="100%" height="100%" fill="#27272a"/>',
    `<rect x="48" y="48" width="${width - 96}" height="${height - 96}" `,
    'fill="none" stroke="#71717a" stroke-width="4"/>',
    `<text x="80" y="140" fill="#d4d4d8" font-size="64">${label}</text>`,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const wideImage = createSvgImage(1800, 900, '1800 × 900');
const tallImage = createSvgImage(900, 1800, '900 × 1800');
const smallImage = createSvgImage(480, 320, '480 × 320');

const meta = {
  title: 'Renderer/Components/ImageLightbox',
  component: ImageLightbox,
  tags: ['autodocs'],
  args: {
    images: [wideImage],
    initialIndex: 0,
    isOpen: true,
    onClose: () => undefined,
  },
} satisfies Meta<typeof ImageLightbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleLargeImage: Story = {};

export const MultipleImages: Story = {
  args: {
    images: [wideImage, tallImage, smallImage],
    initialIndex: 1,
  },
};

export const Loading: Story = {
  render: () => (
    <div className="flex h-[70vh] rounded-xl border border-zinc-700/70 bg-zinc-900/95 p-3">
      <ImageViewport
        source=""
        alt="Loading preview"
        imageKey="loading"
        text={{
          zoomIn: 'Zoom in',
          zoomOut: 'Zoom out',
          originalSize: '1:1',
        }}
        loading={true}
        loadingMessage="Loading image"
        onLoadError={() => undefined}
      />
    </div>
  ),
};

export const OriginalSizeOverflow: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByTestId('image-lightbox-original'));
  },
};

export const LoadFailure: Story = {
  args: {
    images: ['file:///definitely-missing-image.png'],
  },
};
