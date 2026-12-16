// Unit tests for memory context formatting helpers.

import { describe, expect, it } from 'vitest';

import {
  buildMemorySection,
  buildShortTermSectionFromEntries,
  formatSection,
  joinBlocks,
  normalizeShortTermEntries,
} from '../contextSectionFormatter';

describe('contextSectionFormatter', () => {
  it('normalizes short-term entries by trimming and dropping empty rows', () => {
    expect(
      normalizeShortTermEntries([
        { question: '  A  ', answer: '  B  ' },
        { question: '   ', answer: '   ' },
      ])
    ).toEqual([{ question: 'A', answer: 'B' }]);
  });

  it('formats short-term entries as numbered Q/A lines', () => {
    expect(
      buildShortTermSectionFromEntries(
        [
          { question: 'Old', answer: 'Older' },
          { question: 'New', answer: 'Latest' },
        ],
        1
      )
    ).toBe('Q1: New\nA1: Latest');
  });

  it('joins memory blocks with blank lines and formats sections', () => {
    expect(
      formatSection('Memory context', buildMemorySection([{ id: 'm1', content: 'A' }, { id: 'm2', content: 'B' }]))
    ).toBe('Memory context:\n  A\n\n  B');
  });

  it('drops empty blocks before joining', () => {
    expect(joinBlocks(['A', '', 'B'])).toBe('A\n\nB');
  });
});
