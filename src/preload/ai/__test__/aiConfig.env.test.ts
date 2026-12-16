// Regression tests for preventing platform secrets from entering preload config.
import { afterEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invoke(...args),
  },
}));

describe('aiConfig environment isolation', () => {
  const originalOpenAiKey = process.env.OPENAI_API_KEY;
  const originalClaudeKey = process.env.CLAUDE_API_KEY;

  afterEach(() => {
    vi.resetModules();
    process.env.OPENAI_API_KEY = originalOpenAiKey;
    process.env.CLAUDE_API_KEY = originalClaudeKey;
  });

  it('does not use platform AI env keys as runtime apiKey fallbacks', async () => {
    process.env.OPENAI_API_KEY = 'sk-platform-openai';
    process.env.CLAUDE_API_KEY = 'sk-platform-claude';

    const { resolveRuntimeProviderConfig } = await import('../core/aiConfig');

    expect(resolveRuntimeProviderConfig({}, 'openai').apiKey).toBe('');
    expect(resolveRuntimeProviderConfig({}, 'claude').apiKey).toBe('');
  });
});
