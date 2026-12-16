// Mapper and normalization helpers for replay CRUD boundaries.
export const extractErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'Unexpected error.';
};