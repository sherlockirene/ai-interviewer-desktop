// Strip images from historical messages in multi-turn conversations.
// Only the last user message's images are retained to prevent token explosion.

import type { AiMessage } from '../types';

export type StripHistoricalImagesResult = {
  /** Messages with images removed from all historical entries */
  messages: AiMessage[];
  /** Image refs extracted from the last user message (removed from messages array) */
  currentImages: string[];
};

/**
 * Separates the last user message's images from historical messages.
 *
 * Multi-turn conversations can accumulate images quickly. This function:
 * - Removes images from all historical messages (system, assistant, earlier user)
 * - Extracts images from the last user message so callers can process them
 *   (e.g., resolve to base64 or disk path) before reattaching
 *
 * @param messages - Full conversation history with potential image refs
 * @returns Cleaned messages + extracted current images
 */
export const stripHistoricalImages = (
  messages: AiMessage[]
): StripHistoricalImagesResult => {
  const lastUserIndex = findLastUserIndex(messages);
  const currentImages = extractImagesFromMessage(messages, lastUserIndex);

  const strippedMessages = messages.map((msg, index) => {
    if (index === lastUserIndex) {
      // Last user message: strip images (caller will reattach after resolution)
      return { role: msg.role, content: msg.content } as AiMessage;
    }
    // All other messages: no images
    return { role: msg.role, content: msg.content } as AiMessage;
  });

  return { messages: strippedMessages, currentImages };
};

const findLastUserIndex = (messages: AiMessage[]): number => {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      return i;
    }
  }
  return -1;
};

const extractImagesFromMessage = (
  messages: AiMessage[],
  index: number
): string[] => {
  if (index < 0 || index >= messages.length) {
    return [];
  }
  const msg = messages[index] as AiMessage & { images?: string[] };
  return msg.images ?? [];
};
