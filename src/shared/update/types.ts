// Shared update-state contract for main/preload/renderer communication.
export type UpdateState =
  | { status: 'idle'; currentVersion?: string }
  | { status: 'checking'; currentVersion?: string }
  | { status: 'available'; version?: string; currentVersion?: string }
  | {
      status: 'downloading';
      percent: number;
      transferredBytes?: number;
      totalBytes?: number;
      version?: string;
      currentVersion?: string;
    }
  | { status: 'downloaded'; version?: string; currentVersion?: string }
  | { status: 'error'; message?: string; currentVersion?: string };
