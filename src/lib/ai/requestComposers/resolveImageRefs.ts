// Resolve image refs (app://, data:, http) to the format required by a specific AI provider.
//
// IMPORTANT: This module runs in preload context where `electron.app` and `fs` are NOT available.
// app:// URLs are resolved via IPC channels registered in main process.

import { ipcRenderer } from 'electron';
import { readImageFileAsDataUrl } from '../../file/readImageFile';
import { createAppLogger } from '../../logger';

const imageLogger = createAppLogger('main');

/**
 * Resolves an array of image refs to the format required by the provider.
 *
 * Strategy 'base64' (DashScope etc.):
 *   - data:image/... → pass through as-is (full data URL)
 *   - http(s)://...  → pass through as-is
 *   - app://...      → read file via IPC → data URL
 *
 * Strategy 'path' (Ollama):
 *   - data:image/... → extract base64 chunk (fallback when no persisted path exists)
 *   - http(s)://...  → pass through as-is
 *   - app://...      → read file via IPC and return raw base64
 */
export const resolveImageRefs = async (
  refs: string[],
  options: { strategy: 'base64' | 'path' }
): Promise<string[]> => {
  const results: string[] = [];

  for (const [index, ref] of refs.entries()) {
    if (ref.startsWith('data:image/')) {
      if (options.strategy === 'base64') {
        results.push(ref);
      } else {
        // Ollama accepts base64 chunks in images[] — extract the base64 portion
        const base64Match = ref.match(/^data:image\/[^;]+;base64,(.+)$/);
        if (base64Match?.[1]) {
          results.push(base64Match[1]);
        } else {
          imageLogger.warn('ai.image.resolve', {
            strategy: 'path',
            index,
            reason: 'invalid_data_url_format',
            refPreview: `${ref.slice(0, 50)}...`,
          });
        }
      }
      continue;
    }

    if (ref.startsWith('http://') || ref.startsWith('https://')) {
      results.push(ref);
      continue;
    }

    if (ref.startsWith('app://screenshots/')) {
      try {
        if (options.strategy === 'base64') {
          const base64 = await ipcRenderer.invoke('screenshot:readAsBase64', ref);
          if (typeof base64 === 'string' && base64.trim().length > 0) {
            const mimeType = ref.toLowerCase().endsWith('.webp')
              ? 'image/webp'
              : ref.toLowerCase().endsWith('.jpg') || ref.toLowerCase().endsWith('.jpeg')
                ? 'image/jpeg'
                : 'image/png';
            results.push(`data:${mimeType};base64,${base64.trim()}`);
          } else {
            imageLogger.warn('ai.image.resolve', {
              strategy: 'base64',
              index,
              reason: 'screenshot_read_returned_empty',
              ref,
            });
          }
        } else {
          const base64 = await ipcRenderer.invoke('screenshot:readAsBase64', ref);
          if (typeof base64 === 'string' && base64.trim().length > 0) {
            results.push(base64.trim());
          } else {
            imageLogger.warn('ai.image.resolve', {
              strategy: 'path',
              index,
              reason: 'failed_to_read_image',
              ref,
            });
          }
        }
      } catch (error) {
        imageLogger.warn('ai.image.resolve', {
          strategy: options.strategy,
          index,
          reason: 'read_failed',
          ref: ref.slice(0, 100),
          error: error instanceof Error ? error.message : String(error),
        });
      }
      continue;
    }

    if (ref.startsWith('app://')) {
      try {
        if (options.strategy === 'base64') {
          const dataUrl = await readImageFileAsDataUrl(ref);
          results.push(dataUrl);
        } else {
          const base64 = await ipcRenderer.invoke('screenshot:readAsBase64', ref);
          if (typeof base64 === 'string' && base64.trim().length > 0) {
            results.push(base64.trim());
          } else {
            imageLogger.warn('ai.image.resolve', {
              strategy: 'path',
              index,
              reason: 'failed_to_read_image',
              ref,
            });
          }
        }
      } catch (error) {
        imageLogger.warn('ai.image.resolve', {
          strategy: options.strategy,
          index,
          reason: 'read_failed',
          ref: ref.slice(0, 100),
          error: error instanceof Error ? error.message : String(error),
        });
      }
      continue;
    }

    // Treat as bare local file path (for backward compatibility)
    try {
      if (options.strategy === 'base64') {
        const dataUrl = await readImageFileAsDataUrl(ref);
        results.push(dataUrl);
      } else {
        results.push(ref);
      }
    } catch {
      imageLogger.warn('ai.image.resolve', {
        strategy: options.strategy,
        index,
        reason: 'read_failed',
        ref,
      });
    }
  }

  return results;
};
