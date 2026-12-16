// Shared preload error formatting utility for renderer-facing APIs.

/**
 * Normalize unknown errors into a stable, renderer-friendly message.
 */
export const formatPreloadError = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  if (error && typeof error === 'object') {
    const name =
      'name' in error && typeof error.name === 'string' ? error.name : '';
    const message =
      'message' in error && typeof error.message === 'string'
        ? error.message
        : '';
    if (name || message) {
      return [name, message].filter(Boolean).join(': ');
    }
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
};
