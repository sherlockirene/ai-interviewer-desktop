import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REQUEST_ROOT = path.resolve(__dirname, '..');

const readProductionRequestSources = () =>
  readdirSync(REQUEST_ROOT, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.ts'))
    .map(entry => ({
      name: entry.name,
      source: readFileSync(path.join(REQUEST_ROOT, entry.name), 'utf8'),
    }));

describe('AI task preload naming', () => {
  it('生产请求核心不再使用只代表问答的 GenerateAnswer 历史命名', () => {
    const sources = readProductionRequestSources();

    expect(sources.some(item => item.name.includes('GenerateAnswer'))).toBe(false);
    expect(
      sources.some(item => /\bGenerateAnswer[A-Za-z0-9_]*/.test(item.source))
    ).toBe(false);
  });
});
