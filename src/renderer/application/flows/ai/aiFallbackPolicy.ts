// Fallback policy helpers for AI flow.

import { AI_STREAM_FALLBACK_NOTIFICATION } from './aiFlowNotifications';

export const buildAiStreamFallbackNotification = (message?: string) => {
  return {
    ...AI_STREAM_FALLBACK_NOTIFICATION,
    message: message
      ? `${AI_STREAM_FALLBACK_NOTIFICATION.message} ${message}`
      : AI_STREAM_FALLBACK_NOTIFICATION.message,
  };
};

export const resolveAiCancelReason = (input: {
  isTimeout: boolean;
}) => {
  return input.isTimeout ? 'timeout' : 'superseded';
};
