// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ImageLightbox } from '../ImageLightbox';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

function renderLightbox(
  images: string[],
  initialIndex = 0,
  onClose = vi.fn()
) {
  const trigger = document.createElement('button');
  const mount = document.createElement('div');
  document.body.append(trigger, mount);
  trigger.focus();
  const root = createRoot(mount);
  mountedRoots.push(root);
  act(() => {
    root.render(
      <ImageLightbox
        images={images}
        initialIndex={initialIndex}
        isOpen={true}
        onClose={onClose}
      />
    );
  });
  return { root, trigger, onClose };
}

describe('ImageLightbox', () => {
  it('closes with Escape and restores focus to the trigger', () => {
    const onClose = vi.fn();
    const { root, trigger } = renderLightbox(
      ['data:image/png;base64,a'],
      0,
      onClose
    );

    expect(document.body.style.overflow).toBe('hidden');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledOnce();
    act(() => {
      root.render(
        <ImageLightbox
          images={['data:image/png;base64,a']}
          initialIndex={0}
          isOpen={false}
          onClose={onClose}
        />
      );
    });
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  });

  it('navigates images with arrow keys from the requested index', () => {
    renderLightbox(
      ['data:image/png;base64,a', 'data:image/png;base64,b'],
      1
    );

    expect(document.body.textContent).toContain('2 / 2');
    const previousEvent = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      cancelable: true,
    });
    act(() => window.dispatchEvent(previousEvent));
    expect(previousEvent.defaultPrevented).toBe(true);
    expect(document.body.textContent).toContain('1 / 2');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    });
    expect(document.body.textContent).toContain('2 / 2');
  });

  it('closes from the backdrop but not from dialog content', () => {
    const { onClose } = renderLightbox(['data:image/png;base64,a']);
    const dialog = document.body.querySelector('dialog') as HTMLElement;
    act(() => {
      dialog.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = document.body.querySelector(
      '[data-testid="image-lightbox-backdrop"]'
    ) as HTMLElement;
    act(() => {
      backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('uses native dialog semantics', () => {
    renderLightbox(['data:image/png;base64,a']);
    const dialog = document.body.querySelector('dialog');

    expect(dialog?.tagName).toBe('DIALOG');
  });

  it('keeps controls available after an image fails and recovers on navigation', () => {
    renderLightbox([
      'data:image/png;base64,broken',
      'data:image/png;base64,valid',
    ]);
    const image = document.body.querySelector('img') as HTMLImageElement;
    act(() => image.dispatchEvent(new Event('error')));

    expect(document.body.textContent).toContain('Unable to load this image');
    expect(document.body.querySelector('output')).toBeTruthy();
    expect(
      document.body.querySelector('[data-testid="image-lightbox-zoom-in"]')
    ).toBeTruthy();
    const next = document.body.querySelector(
      'button[aria-label="Next image"]'
    ) as HTMLButtonElement;
    act(() => next.click());
    expect(document.body.textContent).not.toContain(
      'Unable to load this image'
    );
    expect(document.body.querySelector('img')).toBeTruthy();
  });

  it('shows loading feedback until the active image loads', () => {
    renderLightbox(['data:image/png;base64,a']);
    expect(document.body.textContent).toContain('Loading image');
    const image = document.body.querySelector('img') as HTMLImageElement;
    Object.defineProperties(image, {
      naturalWidth: { configurable: true, value: 400 },
      naturalHeight: { configurable: true, value: 300 },
    });

    act(() => image.dispatchEvent(new Event('load')));

    expect(document.body.textContent).not.toContain('Loading image');
  });

  it('renders nothing for an empty image collection', () => {
    renderLightbox([]);
    expect(document.body.querySelector('dialog')).toBeNull();
  });
});
