// Keeps AI selection failure provenance intact across the Electron bridge.

const SELECTION_CODE_PREFIX = 'ai_selection:';

type StructuredError = {
  code?: unknown;
  message?: unknown;
  reason?: unknown;
  [key: string]: unknown;
};

const isStructuredError = (value: unknown): value is StructuredError =>
  typeof value === 'object' && value !== null;

/** Encodes the selection phase into the error code that Electron preserves. */
export const encodeAiSelectionBridgeError = (error: unknown): unknown => {
  if (!isStructuredError(error) || typeof error.code !== 'string') {
    return error;
  }
  return {
    ...error,
    code: `${SELECTION_CODE_PREFIX}${error.code}`,
    ...(error instanceof Error ? { message: error.message } : {}),
  };
};

/** Restores the public error code and selection phase in the renderer. */
export const decodeAiSelectionBridgeError = (error: unknown): unknown => {
  if (
    !isStructuredError(error) ||
    typeof error.code !== 'string' ||
    !error.code.startsWith(SELECTION_CODE_PREFIX)
  ) {
    return error;
  }
  return {
    ...error,
    code: error.code.slice(SELECTION_CODE_PREFIX.length),
    phase: 'selection',
  };
};
