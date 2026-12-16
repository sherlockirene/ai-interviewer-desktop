import type { AiProviderRequest } from '../../types';
import type { OllamaChatMessage } from './ollamaChatTypes';
import { resolveImageRefs } from '../../requestComposers/resolveImageRefs';
import { stripHistoricalImages } from '../../requestComposers/stripHistoricalImages';
import { createAppLogger } from '../../../logger';

const ollamaLogger = createAppLogger('main');

/**
 * Build Ollama Chat API messages array from AiProviderRequest.
 *
 * Priority order:
 * 1. normalizedMessages (new cache-friendly format)
 * 2. renderedPrompt (legacy string format)
 * 3. prompt (direct string)
 *
 * Images: only the last user message's images are sent (as absolute disk paths).
 * Historical messages have images stripped.
 */
export const buildOllamaChatMessages = async (
  request: AiProviderRequest
): Promise<OllamaChatMessage[]> => {
  // Priority 1: Use normalizedMessages if available (cache-friendly format)
  if (request.envelope?.normalizedMessages?.length) {
    const { messages: strippedMessages, currentImages } = stripHistoricalImages(
      request.envelope.normalizedMessages
    );

    ollamaLogger.debug('ai.ollama.image_input', {
      currentImageCount: currentImages.length,
      currentImages,
    });

    const resolvedImages = await resolveImageRefs(currentImages, {
      strategy: 'path',
    });

    ollamaLogger.debug('ai.ollama.image_resolved', {
      originalCount: currentImages.length,
      resolvedCount: resolvedImages.length,
    });

    const processedMessages: OllamaChatMessage[] = strippedMessages.map(
      (msg) => ({
        role: msg.role,
        content: msg.content,
      })
    );

    if (resolvedImages.length > 0 && processedMessages.length > 0) {
      for (let i = processedMessages.length - 1; i >= 0; i--) {
        if (processedMessages[i].role === 'user') {
          processedMessages[i].images = resolvedImages;
          break;
        }
      }
    } else if (currentImages.length > 0) {
      ollamaLogger.warn('ai.ollama.images_dropped', {
        reason: 'no_images_resolved',
        originalImages: currentImages,
      });
    }

    return processedMessages.filter(
      (msg) => msg.content.trim().length > 0 || (msg.images?.length ?? 0) > 0
    );
  }

  // Priority 2: Use renderedPrompt if available
  const renderedPrompt = request.envelope?.renderedPrompt?.trim();
  if (renderedPrompt) {
    return [{ role: 'user', content: renderedPrompt }];
  }

  // Priority 3: Use direct prompt string
  const prompt = request.prompt?.trim();
  if (prompt) {
    return [{ role: 'user', content: prompt }];
  }

  throw new Error(
    'Ollama chat request requires messages, renderedPrompt, or prompt.'
  );
};
