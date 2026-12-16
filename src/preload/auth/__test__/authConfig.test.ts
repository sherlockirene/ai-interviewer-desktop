import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('resolveAuthApiBaseUrl', () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    delete process.env.API_BASE_URL;
    delete process.env.BACKEND_URL;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it('uses the official API for standalone builds', async () => {
    const { resolveAuthApiBaseUrl } = await import('../authConfig');
    expect(resolveAuthApiBaseUrl()).toBe('https://api.simpleloop.cn');
  });

  it('keeps an explicit local development endpoint', async () => {
    process.env.API_BASE_URL = ' http://localhost:8787/ ';
    const { resolveAuthApiBaseUrl } = await import('../authConfig');
    expect(resolveAuthApiBaseUrl()).toBe('http://localhost:8787');
  });

  it('ignores empty build settings', async () => {
    process.env.API_BASE_URL = '  ';
    const { resolveAuthApiBaseUrl } = await import('../authConfig');
    expect(resolveAuthApiBaseUrl()).toBe('https://api.simpleloop.cn');
  });

  it('returns API_BASE_URL when set', async () => {
    process.env.API_BASE_URL = 'https://api.simpleloop.cn';
    const { resolveAuthApiBaseUrl } = await import('../authConfig');
    expect(resolveAuthApiBaseUrl()).toBe('https://api.simpleloop.cn');
  });

  it('returns BACKEND_URL when API_BASE_URL is not set', async () => {
    process.env.BACKEND_URL = 'https://backend.example.com';
    const { resolveAuthApiBaseUrl } = await import('../authConfig');
    expect(resolveAuthApiBaseUrl()).toBe('https://backend.example.com');
  });

  it('prefers API_BASE_URL over BACKEND_URL', async () => {
    process.env.API_BASE_URL = 'https://api.simpleloop.cn';
    process.env.BACKEND_URL = 'https://backend.example.com';
    const { resolveAuthApiBaseUrl } = await import('../authConfig');
    expect(resolveAuthApiBaseUrl()).toBe('https://api.simpleloop.cn');
  });

  it('trims trailing slash from configured URL', async () => {
    process.env.API_BASE_URL = 'https://api.simpleloop.cn/';
    const { resolveAuthApiBaseUrl } = await import('../authConfig');
    expect(resolveAuthApiBaseUrl()).toBe('https://api.simpleloop.cn');
  });
});
