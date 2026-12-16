// IPC channel names for interview replay persistence.

export const INTERVIEW_REPLAY_IPC_CHANNELS = {
  listSessions: 'interview-replay:list-sessions',
  getSession: 'interview-replay:get-session',
  upsertSession: 'interview-replay:upsert-session',
  updateSession: 'interview-replay:update-session',
  deleteSession: 'interview-replay:delete-session',
  listCards: 'interview-replay:list-cards',
  listContextCardsBefore: 'interview-replay:list-context-cards-before',
  listCardsLite: 'interview-replay:list-cards-lite',
  getCardDetail: 'interview-replay:get-card-detail',
  cancelCardDetail: 'interview-replay:cancel-card-detail',
  upsertCard: 'interview-replay:upsert-card',
  updateCard: 'interview-replay:update-card',
  deleteCard: 'interview-replay:delete-card',
  countCards: 'interview-replay:count-cards',
  countSessions: 'interview-replay:count-sessions',
} as const;
