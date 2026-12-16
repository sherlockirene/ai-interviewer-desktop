// Renders a zoomable, scrollable, and draggable image viewport.
import { Minus, Plus } from 'lucide-react';
import * as React from 'react';

import { MAX_IMAGE_SCALE, MIN_IMAGE_SCALE } from './imageViewportMath';
import { useImageViewport } from './useImageViewport';

export interface ImageViewportText {
  zoomIn: string;
  zoomOut: string;
  originalSize: string;
}

export interface ImageViewportProps {
  source: string;
  alt: string;
  imageKey: string;
  text: ImageViewportText;
  loading?: boolean;
  loadingMessage?: string;
  loadFailed?: boolean;
  loadFailedMessage?: string;
  onLoadSuccess?: () => void;
  onLoadError: () => void;
}

const TOOL_BUTTON_CLASS = [
  'inline-flex h-7 min-w-7 items-center justify-center rounded-md',
  'border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 text-[var(--ui-text-primary)]',
  'transition hover:bg-[var(--ui-neutral-hover)] focus-visible:outline-none',
  'focus-visible:ring-1 focus-visible:ring-[var(--ui-action)]',
  'disabled:cursor-not-allowed disabled:opacity-40',
].join(' ');

/** Displays one image with explicit zoom controls and native overflow. */
export function ImageViewport({
  source,
  alt,
  imageKey,
  text,
  loading = false,
  loadingMessage,
  loadFailed = false,
  loadFailedMessage,
  onLoadSuccess,
  onLoadError,
}: ImageViewportProps) {
  const viewport = useImageViewport(imageKey);
  const [naturalSize, setNaturalSize] = React.useState({
    width: 0,
    height: 0,
  });

  React.useEffect(() => {
    setNaturalSize({ width: 0, height: 0 });
  }, [imageKey]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          data-testid="image-lightbox-zoom-out"
          aria-label={text.zoomOut}
          className={TOOL_BUTTON_CLASS}
          disabled={viewport.scale <= MIN_IMAGE_SCALE}
          onClick={() => viewport.zoom(-1)}
        >
          <Minus size={15} aria-hidden="true" />
        </button>
        <output className="min-w-12 text-center text-xs text-[var(--ui-text-primary)]">
          {Math.round(viewport.scale * 100)}%
        </output>
        <button
          type="button"
          data-testid="image-lightbox-zoom-in"
          aria-label={text.zoomIn}
          className={TOOL_BUTTON_CLASS}
          disabled={viewport.scale >= MAX_IMAGE_SCALE}
          onClick={() => viewport.zoom(1)}
        >
          <Plus size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid="image-lightbox-original"
          className={TOOL_BUTTON_CLASS}
          onClick={viewport.showOriginal}
        >
          {text.originalSize}
        </button>
      </div>
      <div
        ref={viewport.viewportRef}
        data-testid="image-lightbox-viewport"
        className={[
          'min-h-0 flex-1 overflow-auto rounded-lg bg-[var(--ui-surface-base)]',
          'select-none touch-none',
          viewport.isDragging ? 'cursor-grabbing' : 'cursor-grab',
        ].join(' ')}
        onPointerDown={viewport.onPointerDown}
        onPointerMove={viewport.onPointerMove}
        onPointerUp={viewport.stopDragging}
        onPointerCancel={viewport.stopDragging}
      >
        <div className="relative flex min-h-full min-w-full items-center justify-center">
          {loadFailed ? (
            <output className="select-text text-sm text-[var(--ui-status-error)]">
              {loadFailedMessage}
            </output>
          ) : (
            <>
              {loading ? (
                <output className="absolute text-sm text-[var(--ui-text-secondary)]">
                  {loadingMessage}
                </output>
              ) : null}
              <img
                src={source}
                alt={alt}
                draggable={false}
                onError={onLoadError}
                onLoad={event => {
                  setNaturalSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  });
                  viewport.onImageLoad(event);
                  onLoadSuccess?.();
                }}
                style={{
                  width: `${naturalSize.width * viewport.scale}px`,
                  height: `${naturalSize.height * viewport.scale}px`,
                  maxWidth: 'none',
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
