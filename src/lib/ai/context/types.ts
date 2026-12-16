// Types describing short-term conversational context memory.

/**
 * Role for a stored conversational turn.
 */
export type ContextRole = 'user' | 'assistant';

/**
 * A single turn stored in short-term context memory.
 */
export type ContextTurn = {
  role: ContextRole;
  content: string;
  createdAt: number;
};

/**
 * Configuration for short-term context storage behavior.
 */
export type ContextConfig = {
  maxTurns: number;
};
