// IPC channels for authorization center operations.

export const AUTHORIZATION_CENTER_IPC_CHANNELS = {
  detect: 'authorization-center:detect',
  authorize: 'authorization-center:authorize',
  reset: 'authorization-center:reset',
} as const;
