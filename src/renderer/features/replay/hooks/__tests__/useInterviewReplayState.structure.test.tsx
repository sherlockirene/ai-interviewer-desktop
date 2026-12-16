import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const hooksDirectory = resolve(import.meta.dirname, '..');
const readHookSource = (fileName: string): string =>
  readFileSync(resolve(hooksDirectory, fileName), 'utf8');

describe('useInterviewReplayState composition boundaries', () => {
  it('keeps session actions in a dedicated hook', () => {
    const source = readHookSource('useInterviewReplayState.ts');

    expect(source).toContain("./useReplaySessionActions");
    expect(source).toMatch(/useReplaySessionActions\(/);
  });

  it('keeps review actions in a dedicated hook', () => {
    const source = readHookSource('useInterviewReplayState.ts');

    expect(source).toContain("./useReplayReviewActions");
    expect(source).toMatch(/useReplayReviewActions\(/);
  });

  it('keeps overlay orchestration in a dedicated hook', () => {
    const source = readHookSource('useInterviewReplayState.ts');

    expect(source).toContain("./useReplayOverlayActions");
    expect(source).toMatch(/useReplayOverlayActions\(/);
  });

  it('exposes each extracted boundary as a named hook', () => {
    expect(readHookSource('useReplaySessionActions.ts')).toMatch(
      /export const useReplaySessionActions/
    );
    expect(readHookSource('useReplayReviewActions.ts')).toMatch(
      /export const useReplayReviewActions/
    );
    expect(readHookSource('useReplayOverlayActions.ts')).toMatch(
      /export const useReplayOverlayActions/
    );
  });
});
