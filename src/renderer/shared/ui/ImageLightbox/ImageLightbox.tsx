// Provides a shared in-window image preview for renderer surfaces.
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { ImageViewport } from './ImageViewport';
import { normalizeImageSource } from './imageSource';

export interface ImageLightboxProps {
  images: string[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
}

const ICON_BUTTON_CLASS = [
  'inline-flex h-8 w-8 items-center justify-center rounded-md',
  'border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)]',
  'transition hover:bg-[var(--ui-neutral-hover)] focus-visible:outline-none',
  'focus-visible:ring-1 focus-visible:ring-[var(--ui-action)]',
].join(' ');

/** Renders a modal image viewer with navigation and focus restoration. */
export function ImageLightbox({
  images,
  initialIndex,
  isOpen,
  onClose,
}: ImageLightboxProps) {
  const { t } = useTranslation('interview');
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const safeInitialIndex =
    images.length > 0
      ? Math.min(Math.max(initialIndex, 0), images.length - 1)
      : 0;
  const [currentIndex, setCurrentIndex] = React.useState(safeInitialIndex);
  const [loadState, setLoadState] = React.useState<
    'loading' | 'loaded' | 'failed'
  >('loading');
  const hasMultiple = images.length > 1;

  React.useEffect(() => {
    if (!isOpen || images.length === 0) {
      return;
    }
    triggerRef.current = document.activeElement as HTMLElement | null;
    setCurrentIndex(safeInitialIndex);
    setLoadState('loading');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus();
    };
  }, [images.length, isOpen, safeInitialIndex]);

  const showPrevious = React.useCallback(() => {
    setCurrentIndex(index => (index === 0 ? images.length - 1 : index - 1));
    setLoadState('loading');
  }, [images.length]);

  const showNext = React.useCallback(() => {
    setCurrentIndex(index => (index + 1) % images.length);
    setLoadState('loading');
  }, [images.length]);

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (hasMultiple && event.key === 'ArrowLeft') {
        event.preventDefault();
        showPrevious();
      } else if (hasMultiple && event.key === 'ArrowRight') {
        event.preventDefault();
        showNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasMultiple, isOpen, onClose, showNext, showPrevious]);

  if (!isOpen || images.length === 0) {
    return null;
  }

  const currentImage = images[currentIndex] ?? images[safeInitialIndex];
  const imageKey = `${currentIndex}:${currentImage}`;

  return createPortal(
    <div
      data-testid="image-lightbox-backdrop"
      className="app-no-drag fixed inset-0 z-[70] flex bg-[var(--ui-surface-base)] p-4"
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <dialog
        ref={dialogRef}
        open
        aria-modal="true"
        aria-label={t('imageLightbox.title')}
        tabIndex={-1}
        className={[
          'relative m-auto flex h-full max-h-[92vh] w-full max-w-[94vw]',
          'flex-col rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]',
          'p-3 shadow-xl backdrop-blur focus:outline-none',
        ].join(' ')}
      >
        <header className="mb-2 flex items-center justify-between">
          <span className="select-text text-xs text-[var(--ui-text-secondary)]">
            {currentIndex + 1} / {images.length}
          </span>
          <button
            type="button"
            aria-label={t('imageLightbox.close')}
            className={ICON_BUTTON_CLASS}
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <ImageViewport
          source={normalizeImageSource(currentImage)}
          imageKey={imageKey}
          alt={t('imageLightbox.imageAlt', {
            index: currentIndex + 1,
            total: images.length,
          })}
          text={{
            zoomIn: t('imageLightbox.zoomIn'),
            zoomOut: t('imageLightbox.zoomOut'),
            originalSize: t('imageLightbox.originalSize'),
          }}
          loading={loadState === 'loading'}
          loadingMessage={t('imageLightbox.loading')}
          loadFailed={loadState === 'failed'}
          loadFailedMessage={t('imageLightbox.loadFailed')}
          onLoadSuccess={() => setLoadState('loaded')}
          onLoadError={() => setLoadState('failed')}
        />
        {hasMultiple ? (
          <>
            <button
              type="button"
              aria-label={t('imageLightbox.previous')}
              className={`${ICON_BUTTON_CLASS} absolute left-5 top-1/2`}
              onClick={showPrevious}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('imageLightbox.next')}
              className={`${ICON_BUTTON_CLASS} absolute right-5 top-1/2`}
              onClick={showNext}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </dialog>
    </div>,
    document.body
  );
}
