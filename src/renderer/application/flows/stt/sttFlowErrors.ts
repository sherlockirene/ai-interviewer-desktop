// Error helpers for STT flow orchestration.

export const parseSttFlowError = (
  error: unknown
): { code: string; reason: string | null; message: string | null } => {
  if (typeof error === 'string') {
    return { code: error, reason: null, message: null };
  }
  if (error && typeof error === 'object') {
    const rawCode = (error as { code?: unknown }).code;
    const details = (error as { details?: unknown }).details;
    const rawReason =
      (error as { reason?: unknown }).reason ??
      (details && typeof details === 'object'
        ? (details as { reason?: unknown }).reason
        : undefined);
    const rawMessage = (error as { message?: unknown }).message;
    return {
      code: typeof rawCode === 'string' ? rawCode : 'unknown',
      reason: typeof rawReason === 'string' ? rawReason : null,
      message: typeof rawMessage === 'string' ? rawMessage : null,
    };
  }
  return { code: 'unknown', reason: null, message: null };
};
