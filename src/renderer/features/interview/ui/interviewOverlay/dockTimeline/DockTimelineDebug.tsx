import * as React from 'react';
import { useTranslation } from 'react-i18next';

export interface DockDebugRect {
  left: number;
  right: number;
  width: number;
}

export interface DockDebugMarker {
  index: number;
  localCenterX: number;
  clientCenterX: number;
  domCenterX: number | null;
  domDeltaX: number | null;
  scale: number;
  hitLeft: number;
  hitRight: number;
}

export interface DockDebugSnapshot {
  mode: 'live' | 'frozen';
  cardCount: number;
  totalCount: number;
  hasMore: boolean;
  activeCardIndex: number;
  resolvedIndex: number | null;
  pointerClientX: number | null;
  pointerLayoutX: number | null;
  scrollLeft: number;
  scrollClientWidth: number;
  scrollScrollWidth: number;
  scrollOverflowX: string;
  layoutWidth: number;
  contentOffsetX: number;
  scrollRect: DockDebugRect | null;
  contentRect: DockDebugRect | null;
  sentinelRect: DockDebugRect | null;
  positionLabelText: string;
  positionLabelRect: DockDebugRect | null;
  markers: DockDebugMarker[];
}

export const DOCK_DEBUG_STORAGE_KEY = 'dock-debug';

export function isDockDebugEnabled(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }

  return (
    import.meta.env.DEV &&
    window.localStorage.getItem(DOCK_DEBUG_STORAGE_KEY) === '1'
  );
}

export function toDebugRect(rect: DOMRect | null): DockDebugRect | null {
  if (!rect) {
    return null;
  }

  return {
    left: Math.round(rect.left * 100) / 100,
    right: Math.round(rect.right * 100) / 100,
    width: Math.round(rect.width * 100) / 100,
  };
}

function isEditableDebugKeyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

function formatDebugValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return 'null';
  }

  return String(Math.round(value * 100) / 100);
}

export function formatDebugSnapshot(
  snapshot: DockDebugSnapshot | null
): string {
  if (!snapshot) {
    return 'dock debug: no hover snapshot';
  }

  const lines = [
    'dock debug snapshot',
    `cardCount: ${snapshot.cardCount}`,
    `totalCount: ${snapshot.totalCount}`,
    `hasMore: ${snapshot.hasMore}`,
    `mode: ${snapshot.mode}`,
    `activeCardIndex: ${snapshot.activeCardIndex}`,
    `resolvedIndex: ${snapshot.resolvedIndex ?? 'null'}`,
    `pointer.clientX: ${formatDebugValue(snapshot.pointerClientX)}`,
    `pointer.layoutX: ${formatDebugValue(snapshot.pointerLayoutX)}`,
    `scrollLeft: ${formatDebugValue(snapshot.scrollLeft)}`,
    `scroll.clientWidth: ${formatDebugValue(snapshot.scrollClientWidth)}`,
    `scroll.scrollWidth: ${formatDebugValue(snapshot.scrollScrollWidth)}`,
    `scroll.overflowX: ${snapshot.scrollOverflowX}`,
    `layoutWidth: ${formatDebugValue(snapshot.layoutWidth)}`,
    `contentOffsetX: ${formatDebugValue(snapshot.contentOffsetX)}`,
    `scrollRect.left: ${formatDebugValue(snapshot.scrollRect?.left ?? null)}`,
    `scrollRect.width: ${formatDebugValue(snapshot.scrollRect?.width ?? null)}`,
    `contentRect.left: ${formatDebugValue(snapshot.contentRect?.left ?? null)}`,
    `contentRect.width: ${formatDebugValue(snapshot.contentRect?.width ?? null)}`,
    `sentinelRect.left: ${formatDebugValue(snapshot.sentinelRect?.left ?? null)}`,
    `sentinelRect.width: ${formatDebugValue(
      snapshot.sentinelRect?.width ?? null
    )}`,
    `positionLabel.text: ${snapshot.positionLabelText}`,
    `positionLabelRect.left: ${formatDebugValue(
      snapshot.positionLabelRect?.left ?? null
    )}`,
    `positionLabelRect.width: ${formatDebugValue(
      snapshot.positionLabelRect?.width ?? null
    )}`,
    'markers:',
  ];

  for (const marker of snapshot.markers) {
    lines.push(
      `  [${marker.index}] localCenter=${formatDebugValue(
        marker.localCenterX
      )} ` +
        `clientCenter=${formatDebugValue(marker.clientCenterX)} ` +
        `domCenter=${formatDebugValue(marker.domCenterX)} ` +
        `domDelta=${formatDebugValue(marker.domDeltaX)} ` +
        `scale=${formatDebugValue(marker.scale)} ` +
        `hit=[${formatDebugValue(marker.hitLeft)},${formatDebugValue(
          marker.hitRight
        )}]`
    );
  }

  return lines.join('\n');
}

export function useDockTimelineDebugShortcuts({
  debugEnabled,
  copyDebugSnapshot,
  freezeDebugSnapshot,
}: {
  debugEnabled: boolean;
  copyDebugSnapshot: () => void;
  freezeDebugSnapshot: () => void;
}) {
  React.useEffect(() => {
    if (!debugEnabled) {
      return;
    }

    const handleDebugKeyDown = (event: KeyboardEvent) => {
      if (
        !event.shiftKey ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isEditableDebugKeyTarget(event.target)
      ) {
        return;
      }

      const normalizedKey = event.key.toLowerCase();
      if (normalizedKey === 'd') {
        event.preventDefault();
        freezeDebugSnapshot();
        return;
      }
      if (normalizedKey === 'c') {
        event.preventDefault();
        copyDebugSnapshot();
      }
    };

    window.addEventListener('keydown', handleDebugKeyDown);
    return () => {
      window.removeEventListener('keydown', handleDebugKeyDown);
    };
  }, [copyDebugSnapshot, debugEnabled, freezeDebugSnapshot]);
}

export function DockTimelineDebugPanel({
  copiedDebugText,
  displayedDebugSnapshot,
  frozenDebugSnapshot,
  onClearFrozenDebugSnapshot,
  onCopyDebugSnapshot,
  onFreezeDebugSnapshot,
}: {
  copiedDebugText: string;
  displayedDebugSnapshot: DockDebugSnapshot | null;
  frozenDebugSnapshot: DockDebugSnapshot | null;
  onClearFrozenDebugSnapshot: (
    event: React.MouseEvent<HTMLButtonElement>
  ) => void;
  onCopyDebugSnapshot: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onFreezeDebugSnapshot: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const { t } = useTranslation('interview');
  return (
    <div
      data-testid="dock-debug-panel"
      className="absolute left-1 top-full z-50 mt-1 w-[360px] rounded border border-[var(--ui-border)] bg-[var(--ui-surface-base)] p-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] shadow-lg"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--ui-status-info)]">
          {t('dockTimeline.debug.title')}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="dock-debug-freeze"
            className="rounded border border-[var(--ui-status-info-border)] px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-action)] hover:bg-[var(--ui-selected-surface)]"
            onClick={onFreezeDebugSnapshot}
          >
            {t('dockTimeline.debug.freeze')}
          </button>
          {frozenDebugSnapshot ? (
            <button
              type="button"
              data-testid="dock-debug-clear"
              className="rounded border border-[var(--ui-border)] px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
              onClick={onClearFrozenDebugSnapshot}
            >
              {t('dockTimeline.debug.live')}
            </button>
          ) : null}
          <button
            type="button"
            data-testid="dock-debug-copy"
            className="rounded border border-[var(--ui-border)] px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
            onClick={onCopyDebugSnapshot}
          >
            {t('dockTimeline.debug.copy')}
          </button>
        </div>
      </div>
      <div className="mb-1 text-[length:var(--ui-font-size-9px)] leading-tight text-[var(--ui-text-secondary)]">
        <span className="mr-2">{t('dockTimeline.debug.freezeShortcut')}</span>
        <span>{t('dockTimeline.debug.copyShortcut')}</span>
      </div>
      <pre className="max-h-52 overflow-auto whitespace-pre-wrap font-mono leading-tight">
        {formatDebugSnapshot(displayedDebugSnapshot)}
      </pre>
      {copiedDebugText ? (
        <textarea
          readOnly
          aria-label={t('dockTimeline.debug.copiedSnapshot')}
          className="mt-1 h-12 w-full resize-none rounded border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-1 font-mono text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-primary)]"
          value={copiedDebugText}
        />
      ) : null}
    </div>
  );
}
