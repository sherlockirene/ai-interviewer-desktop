// Tests for platform-aware dev startup planning.
import { describe, expect, it } from 'vitest';

import { resolveDevStartupPlan } from '../resolveDevStartupPlan';

describe('resolveDevStartupPlan', () => {
  it('isolates local development profile and both Qdrant clients', () => {
    const plan = resolveDevStartupPlan({ platform: 'darwin', projectRoot: '/app', env: {} });
    expect(plan.launchEnv).toMatchObject({
      INTERVIEWER_DEV_PROFILE: '1', QDRANT_URL: 'http://127.0.0.1:16343',
      VITE_QDRANT_URL: 'http://127.0.0.1:16343',
    });
  });

  it('selects macOS STT on darwin without helper environment', () => {
    const plan = resolveDevStartupPlan({
      platform: 'darwin',
      projectRoot: '/workspace/ai-interviewer',
      env: {},
    });

    expect(plan.launchEnv).toEqual({
      NODE_ENV: 'development',
      INTERVIEWER_DEV_PROFILE: '1',
      INTERVIEWER_DEV_LOCAL_QDRANT: '1',
      QDRANT_URL: 'http://127.0.0.1:16343',
      VITE_QDRANT_URL: 'http://127.0.0.1:16343',
      STT_PROVIDER: 'macos',
      QDRANT_BINARY_PATH:
        '/workspace/ai-interviewer/resources/qdrant/qdrant',
    });
    expect(plan.setupCommands).toEqual([
      { command: 'pnpm', args: ['run', 'download:qdrant'] },
    ]);
  });

  it('keeps an explicit macOS provider without helper environment', () => {
    const plan = resolveDevStartupPlan({
      platform: 'darwin',
      projectRoot: '/workspace/ai-interviewer',
      env: {
        STT_PROVIDER: 'macos',
      },
    });

    expect(plan.launchEnv).toEqual({
      NODE_ENV: 'development',
      INTERVIEWER_DEV_PROFILE: '1',
      INTERVIEWER_DEV_LOCAL_QDRANT: '1',
      QDRANT_URL: 'http://127.0.0.1:16343',
      VITE_QDRANT_URL: 'http://127.0.0.1:16343',
      STT_PROVIDER: 'macos',
      QDRANT_BINARY_PATH:
        '/workspace/ai-interviewer/resources/qdrant/qdrant',
    });
  });

  it('does not force macOS STT on non-darwin platforms', () => {
    const plan = resolveDevStartupPlan({
      platform: 'linux',
      projectRoot: '/workspace/ai-interviewer',
      env: {},
    });

    expect(plan.launchEnv).toEqual({
      NODE_ENV: 'development',
      INTERVIEWER_DEV_PROFILE: '1',
      INTERVIEWER_DEV_LOCAL_QDRANT: '1',
      QDRANT_URL: 'http://127.0.0.1:16343',
      VITE_QDRANT_URL: 'http://127.0.0.1:16343',
      QDRANT_BINARY_PATH:
        '/workspace/ai-interviewer/resources/qdrant/qdrant',
    });
  });

  it('keeps another explicitly selected provider', () => {
    const plan = resolveDevStartupPlan({
      platform: 'darwin',
      projectRoot: '/workspace/ai-interviewer',
      env: {
        STT_PROVIDER: 'openai',
      },
    });

    expect(plan.launchEnv).toEqual({
      NODE_ENV: 'development',
      INTERVIEWER_DEV_PROFILE: '1',
      INTERVIEWER_DEV_LOCAL_QDRANT: '1',
      QDRANT_URL: 'http://127.0.0.1:16343',
      VITE_QDRANT_URL: 'http://127.0.0.1:16343',
      STT_PROVIDER: 'openai',
      QDRANT_BINARY_PATH:
        '/workspace/ai-interviewer/resources/qdrant/qdrant',
    });
  });

  it('keeps an explicit Qdrant binary without scheduling a download', () => {
    const plan = resolveDevStartupPlan({
      platform: 'darwin',
      projectRoot: '/workspace/ai-interviewer',
      env: {
        QDRANT_BINARY_PATH: '/opt/qdrant/bin/qdrant',
      },
    });

    expect(plan.launchEnv.QDRANT_BINARY_PATH).toBe(
      '/opt/qdrant/bin/qdrant'
    );
    expect(plan.setupCommands).toEqual([]);
  });

  it('skips the local binary setup for a remote Qdrant URL', () => {
    const plan = resolveDevStartupPlan({
      platform: 'darwin',
      projectRoot: '/workspace/ai-interviewer',
      env: {
        QDRANT_URL: 'https://qdrant.example.com',
      },
    });

    expect(plan.launchEnv.INTERVIEWER_DEV_LOCAL_QDRANT).toBe('0');
    expect(plan.launchEnv.QDRANT_URL).toBe('https://qdrant.example.com');
    expect(plan.launchEnv.VITE_QDRANT_URL).toBe('https://qdrant.example.com');
    expect(plan.launchEnv.QDRANT_BINARY_PATH).toBeUndefined();
    expect(plan.setupCommands).toEqual([]);
  });
});
