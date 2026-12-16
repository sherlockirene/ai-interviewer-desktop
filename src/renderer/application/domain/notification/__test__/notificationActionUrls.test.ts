// Unit tests for notification recovery URL resolution precedence.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetRuntimeWebPurchaseUrlForStories,
  resolveWebPurchaseUrl,
  resolveWebPurchaseUrlFromEnv,
  setRuntimeWebPurchaseUrl,
} from '../mappings/shared/notificationActionUrls';

describe('notificationActionUrls', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    resetRuntimeWebPurchaseUrlForStories();
  });

  it('resolves env explicit purchase url', () => {
    vi.stubEnv('VITE_WEB_PURCHASE_URL', 'http://localhost:3000/buy');

    expect(resolveWebPurchaseUrlFromEnv()).toBe('http://localhost:3000/buy');
  });

  it('resolves env base url by appending /buy', () => {
    vi.stubEnv('VITE_WEB_BASE_URL', 'http://localhost:3000/');

    expect(resolveWebPurchaseUrlFromEnv()).toBe('http://localhost:3000/buy');
  });

  it('prefers runtime config over env fallback', () => {
    vi.stubEnv('VITE_WEB_PURCHASE_URL', 'http://localhost:3000/buy');
    setRuntimeWebPurchaseUrl('https://pay.example.com/buy');

    expect(resolveWebPurchaseUrl()).toBe('https://pay.example.com/buy');
  });
});
