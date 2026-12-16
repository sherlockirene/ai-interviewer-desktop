// useDockTimelineDebugState owns debug snapshot freeze/copy shortcuts.
import * as React from 'react';
import {
  type DockDebugSnapshot,
  formatDebugSnapshot,
  isDockDebugEnabled,
  useDockTimelineDebugShortcuts,
} from './DockTimelineDebug';

export function useDockTimelineDebugState() {
  const debugEnabled = React.useMemo(isDockDebugEnabled, []);
  const [debugSnapshot, setDebugSnapshot] =
    React.useState<DockDebugSnapshot | null>(null);
  const [frozenDebugSnapshot, setFrozenDebugSnapshot] =
    React.useState<DockDebugSnapshot | null>(null);
  const debugSnapshotRef = React.useRef<DockDebugSnapshot | null>(null);
  const frozenDebugSnapshotRef = React.useRef<DockDebugSnapshot | null>(null);
  const [copiedDebugText, setCopiedDebugText] = React.useState('');

  const copyDebugSnapshot = React.useCallback(
    (snapshot: DockDebugSnapshot | null) => {
      const text = formatDebugSnapshot(snapshot);
      setCopiedDebugText(text);
      void navigator.clipboard?.writeText(text);
    },
    []
  );

  const freezeDebugSnapshot = React.useCallback(() => {
    const sourceSnapshot = debugSnapshotRef.current;
    const nextFrozenSnapshot = sourceSnapshot
      ? { ...sourceSnapshot, mode: 'frozen' as const }
      : null;
    frozenDebugSnapshotRef.current = nextFrozenSnapshot;
    setFrozenDebugSnapshot(nextFrozenSnapshot);
  }, []);

  const handleCopyDebugSnapshot = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      copyDebugSnapshot(
        frozenDebugSnapshotRef.current ?? debugSnapshotRef.current
      );
    },
    [copyDebugSnapshot]
  );

  const handleFreezeDebugSnapshot = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      freezeDebugSnapshot();
    },
    [freezeDebugSnapshot]
  );

  const handleClearFrozenDebugSnapshot = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      frozenDebugSnapshotRef.current = null;
      setFrozenDebugSnapshot(null);
    },
    []
  );

  const copyCurrentDebugSnapshot = React.useCallback(() => {
    copyDebugSnapshot(
      frozenDebugSnapshotRef.current ?? debugSnapshotRef.current
    );
  }, [copyDebugSnapshot]);

  useDockTimelineDebugShortcuts({
    debugEnabled,
    copyDebugSnapshot: copyCurrentDebugSnapshot,
    freezeDebugSnapshot,
  });

  const setLiveDebugSnapshot = React.useCallback(
    (nextDebugSnapshot: DockDebugSnapshot) => {
      debugSnapshotRef.current = nextDebugSnapshot;
      setDebugSnapshot(nextDebugSnapshot);
    },
    []
  );

  return {
    copiedDebugText,
    debugEnabled,
    displayedDebugSnapshot: frozenDebugSnapshot ?? debugSnapshot,
    frozenDebugSnapshot,
    handleClearFrozenDebugSnapshot,
    handleCopyDebugSnapshot,
    handleFreezeDebugSnapshot,
    setLiveDebugSnapshot,
  };
}
