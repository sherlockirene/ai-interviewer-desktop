import { ChevronDown } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ImageLightbox,
  normalizeImageSource,
} from 'renderer/shared/ui/ImageLightbox';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

type ImagePreviewProps = {
  images: string[];
};

export function ImagePreview({ images }: ImagePreviewProps) {
  const { t } = useTranslation('interview');
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const handleClosePreview = React.useCallback(() => {
    setPreviewOpen(false);
  }, []);

  if (!images || images.length === 0) return null;

  const currentImage = images[currentIndex];
  const hasMultiple = images.length > 1;

  const handlePrev = () => {
    setCurrentIndex(prev => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex(prev => (prev === images.length - 1 ? 0 : prev + 1));
  };

  return (
    <div
      data-testid="replay-card-image-preview"
      className="flex h-full flex-col"
    >
      <h4
        className={`mb-2 text-[length:var(--ui-font-size-10px)] font-medium tracking-wide ${UI_SURFACE.textMuted}`}
      >
        Attached Images ({images.length})
      </h4>

      {/* Main image display */}
      <div className="relative flex-1 min-h-0">
        <button
          type="button"
          aria-label={t('imageLightbox.openImage', {
            index: currentIndex + 1,
          })}
          onClick={() => setPreviewOpen(true)}
          className="h-full w-full cursor-zoom-in overflow-hidden rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)]"
        >
          <img
            src={normalizeImageSource(currentImage)}
            alt={t('imageLightbox.imageAlt', {
              index: currentIndex + 1,
              total: images.length,
            })}
            className="h-full w-full object-contain"
          />
        </button>

        {/* Navigation arrows */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-1 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ui-surface-card)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] transition"
              aria-label={t('overlay.previousImage')}
            >
              <ChevronDown className="h-3.5 w-3.5 -rotate-90" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute right-1 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ui-surface-card)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] transition"
              aria-label={t('overlay.nextImage')}
            >
              <ChevronDown className="h-3.5 w-3.5 rotate-90" />
            </button>
          </>
        )}
      </div>

      {/* Image counter and thumbnails */}
      {hasMultiple && (
        <div className="mt-2 flex items-center justify-between">
          <span className={`text-[length:var(--ui-font-size-10px)] ${UI_SURFACE.textMuted}`}>
            {currentIndex + 1} / {images.length}
          </span>
          <div className="flex gap-1">
            {images.slice(0, 5).map((img, idx) => (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: thumbnails use index as they don't have unique IDs
                key={`thumb-${idx}`}
                type="button"
                data-testid="image-preview-thumbnail"
                onClick={() => setCurrentIndex(idx)}
                className={`h-6 w-6 overflow-hidden rounded border transition ${
                  idx === currentIndex
                    ? 'border-[var(--ui-status-success-border)] ring-1 ring-[var(--ui-status-success-border)]'
                    : 'border-[var(--ui-border)] opacity-60 hover:opacity-100'
                }`}
              >
                <img
                  src={normalizeImageSource(img)}
                  alt={`Thumbnail ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
            {images.length > 5 && (
              <span
                className={`flex h-6 items-center text-[length:var(--ui-font-size-9px)] ${UI_SURFACE.textMuted}`}
              >
                +{images.length - 5}
              </span>
            )}
          </div>
        </div>
      )}
      <ImageLightbox
        images={images}
        initialIndex={currentIndex}
        isOpen={previewOpen}
        onClose={handleClosePreview}
      />
    </div>
  );
}
