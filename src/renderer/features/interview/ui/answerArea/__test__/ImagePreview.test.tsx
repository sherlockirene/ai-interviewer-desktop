// Tests for ImagePreview component
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ImagePreview } from '../ImagePreview';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('ImagePreview', () => {
  it('renders nothing when no images are provided', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<ImagePreview images={[]} />);
    });

    expect(container.innerHTML).toBe('');
  });

  it('renders single image without navigation', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<ImagePreview images={['data:image/png;base64,abc123']} />);
    });

    expect(container.textContent).toContain('Attached Images (1)');
    expect(container.querySelector('img')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Previous image"]')).toBeFalsy();
    expect(container.querySelector('button[aria-label="Next image"]')).toBeFalsy();
  });

  it('renders multiple images with navigation arrows', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <ImagePreview
          images={[
            'data:image/png;base64,image1',
            'data:image/png;base64,image2',
            'data:image/png;base64,image3',
          ]}
        />
      );
    });

    expect(container.textContent).toContain('Attached Images (3)');
    expect(container.textContent).toContain('1 / 3');
    expect(container.querySelector('button[aria-label="Previous image"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Next image"]')).toBeTruthy();
  });

  it('navigates to next image when next button is clicked', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <ImagePreview
          images={[
            'data:image/png;base64,image1',
            'data:image/png;base64,image2',
          ]}
        />
      );
    });

    expect(container.textContent).toContain('1 / 2');

    const nextButton = container.querySelector('button[aria-label="Next image"]');
    act(() => {
      nextButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('2 / 2');
  });

  it('navigates to previous image when prev button is clicked', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <ImagePreview
          images={[
            'data:image/png;base64,image1',
            'data:image/png;base64,image2',
          ]}
        />
      );
    });

    // First go to next image
    const nextButton = container.querySelector('button[aria-label="Next image"]');
    act(() => {
      nextButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain('2 / 2');

    // Then go back
    const prevButton = container.querySelector('button[aria-label="Previous image"]');
    act(() => {
      prevButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain('1 / 2');
  });

  it('shows thumbnails for multiple images', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <ImagePreview
          images={[
            'data:image/png;base64,image1',
            'data:image/png;base64,image2',
            'data:image/png;base64,image3',
          ]}
        />
      );
    });

    const thumbnails = container.querySelectorAll(
      '[data-testid="image-preview-thumbnail"]'
    );
    expect(thumbnails.length).toBe(3);
  });

  it('shows "+N" indicator when there are more than 5 images', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <ImagePreview
          images={[
            'data:image/png;base64,image1',
            'data:image/png;base64,image2',
            'data:image/png;base64,image3',
            'data:image/png;base64,image4',
            'data:image/png;base64,image5',
            'data:image/png;base64,image6',
            'data:image/png;base64,image7',
          ]}
        />
      );
    });

    expect(container.textContent).toContain('+2');
  });

  it('has correct data-testid attribute', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<ImagePreview images={['data:image/png;base64,test']} />);
    });

    expect(container.querySelector('[data-testid="replay-card-image-preview"]')).toBeTruthy();
  });

  it('opens the current image in a lightbox from its selected index', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    act(() => {
      root.render(
        <ImagePreview
          images={[
            'data:image/png;base64,image1',
            'data:image/png;base64,image2',
          ]}
        />
      );
    });
    const nextButton = container.querySelector(
      'button[aria-label="Next image"]'
    ) as HTMLButtonElement;
    act(() => nextButton.click());
    const openButton = container.querySelector(
      'button[aria-label="Preview image 2"]'
    ) as HTMLButtonElement | null;

    expect(openButton).toBeTruthy();
    act(() => openButton?.click());
    expect(document.body.querySelector('dialog')).toBeTruthy();
    expect(document.body.textContent).toContain('2 / 2');
  });

  it('uses small thumbnails only for inline selection', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    act(() => {
      root.render(
        <ImagePreview
          images={[
            'data:image/png;base64,image1',
            'data:image/png;base64,image2',
          ]}
        />
      );
    });
    const thumbnailButtons = container.querySelectorAll(
      '[data-testid="image-preview-thumbnail"]'
    );

    expect(thumbnailButtons).toHaveLength(2);
    act(() => (thumbnailButtons[1] as HTMLButtonElement).click());
    expect(document.body.querySelector('dialog')).toBeNull();
    expect(container.textContent).toContain('2 / 2');
  });

  it('preserves blob image sources', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    act(() => {
      root.render(<ImagePreview images={['blob:http://localhost/image']} />);
    });
    const image = container.querySelector('img') as HTMLImageElement;

    expect(image.getAttribute('src')).toBe('blob:http://localhost/image');
  });
});
