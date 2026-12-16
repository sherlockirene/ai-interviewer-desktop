import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readSource = (relativePath: string): string =>
  readFileSync(new URL(`../stt/${relativePath}`, import.meta.url), 'utf8');

describe('sttBuiltinProviderDefinitions', () => {
  it('集中内置 Provider 能力目录与运行时绑定的装配职责', () => {
    const source = readSource('sttBuiltinProviderDefinitions.ts');

    expect(source).toContain(
      'export type BuiltinSttProviderDefinitionOptions'
    );
    expect(source).toContain(
      'export const createBuiltinSttProviderDefinitions'
    );
  });
});
