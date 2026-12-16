// Interview replay ID and title helpers.

/**
 * Builds a default title for a session created at a given timestamp.
 */
export const createDefaultTitle = (startedAt: number): string => {
  const date = new Date(startedAt);
  const stamp = date.toISOString().slice(0, 16).replace('T', ' ');
  return `Interview ${stamp}`;
};

/**
 * Builds a unique session id using the timestamp and random suffix.
 */
export const createSessionId = (startedAt: number): string => {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `interview_${startedAt}_${suffix}`;
};

/**
 * Builds a unique card id using the timestamp and random suffix.
 */
export const createCardId = (createdAt: number): string => {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `card_${createdAt}_${suffix}`;
};
