import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readSource = (relativePath: string): string =>
  readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');

describe('aiTaskRequestPreparation', () => {
  it('集中请求组装、上下文和生命周期准备职责', () => {
    const source = readSource('aiTaskRequestPreparation.ts');

    expect(source).toContain('export const prepareAiTaskRequest');
    expect(source).toContain('export const buildAiTaskRequestContext');
    expect(source).toContain('export const createAiTaskLifecycleForUnpreparedInput');
    expect(source).toContain('export const createAiTaskLifecycleFromPreparedInput');
  });
});
