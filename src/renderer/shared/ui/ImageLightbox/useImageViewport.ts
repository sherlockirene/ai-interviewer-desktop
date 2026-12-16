// Manages image fitting, manual zoom, and drag-to-scroll interactions.
import * as React from 'react';

import { calculateFitScale, stepScale } from './imageViewportMath';

interface ImageSize {
  width: number;
  height: number;
}

interface DragState {
  pointerId: number;
  clientX: number;
  clientY: number;
  scrollLeft: number;
  scrollTop: number;
}

/** Provides transient viewport state for one active preview image. */
export function useImageViewport(imageKey: string) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const imageSizeRef = React.useRef<ImageSize | null>(null);
  const dragRef = React.useRef<DragState | null>(null);
  const [scale, setScale] = React.useState(1);
  const [mode, setMode] = React.useState<'fit' | 'manual'>('fit');
  const [isDragging, setIsDragging] = React.useState(false);

  const fit = React.useCallback(() => {
    const viewport = viewportRef.current;
    const imageSize = imageSizeRef.current;
    if (!viewport || !imageSize) {
      return;
    }
    setScale(
      calculateFitScale(
        imageSize.width,
        imageSize.height,
        viewport.clientWidth,
        viewport.clientHeight
      )
    );
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  }, []);

  React.useEffect(() => {
    imageSizeRef.current = null;
    dragRef.current = null;
    setScale(1);
    setMode('fit');
    setIsDragging(false);
  }, [imageKey]);

  React.useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => {
      if (mode === 'fit') {
        fit();
      }
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [fit, mode]);

  const onImageLoad = React.useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      imageSizeRef.current = {
        width: event.currentTarget.naturalWidth,
        height: event.currentTarget.naturalHeight,
      };
      fit();
    },
    [fit]
  );

  const zoom = React.useCallback((direction: -1 | 1) => {
    setMode('manual');
    setScale(current => stepScale(current, direction));
  }, []);

  const showOriginal = React.useCallback(() => {
    setMode('manual');
    setScale(1);
  }, []);

  const onPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const viewport = event.currentTarget;
      const overflows =
        viewport.scrollWidth > viewport.clientWidth ||
        viewport.scrollHeight > viewport.clientHeight;
      if (!overflows) {
        return;
      }
      dragRef.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        scrollLeft: viewport.scrollLeft,
        scrollTop: viewport.scrollTop,
      };
      viewport.setPointerCapture?.(event.pointerId);
      setIsDragging(true);
    },
    []
  );

  const onPointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      event.preventDefault();
      event.currentTarget.scrollLeft =
        drag.scrollLeft + drag.clientX - event.clientX;
      event.currentTarget.scrollTop =
        drag.scrollTop + drag.clientY - event.clientY;
    },
    []
  );

  const stopDragging = React.useCallback(() => {
    dragRef.current = null;
    setIsDragging(false);
  }, []);

  return {
    viewportRef,
    scale,
    isDragging,
    onImageLoad,
    zoom,
    showOriginal,
    onPointerDown,
    onPointerMove,
    stopDragging,
  };
}
