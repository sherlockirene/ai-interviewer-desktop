// Shared permission types for cross-process authorization checks.

/**
 * Enumerates permission domains required by input features.
 */
export type PermissionId = 'microphone' | 'screen' | 'speech';

/**
 * Normalized permission status values exposed across processes.
 */
export type PermissionStatus =
  | 'granted'
  | 'denied'
  | 'restricted'
  | 'not_determined'
  | 'unavailable';
