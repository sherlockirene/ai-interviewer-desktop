// Shared helpers for formatting memory context sections.

import type { MemoryChunk } from '../types';
import type { ShortTermEntry } from '../contracts/ContextAssembler';

export const formatSection = (title: string, body: string) => {
  const indentedBody = body
    .split('\n')
    .map(line => (line.length === 0 ? '' : `  ${line}`))
    .join('\n');

  return `${title}:\n${indentedBody}`;
};

export const buildShortTermSectionFromEntries = (
  entries: ShortTermEntry[],
  shortTermN: number
) => {
  if (shortTermN <= 0) {
    return '';
  }

  const recent = entries.slice(-shortTermN);
  const lines: string[] = [];
  let index = 1;

  for (const entry of recent) {
    const question = entry.question.trim();
    const answer = entry.answer?.trim() ?? '';
    if (question.length === 0 && answer.length === 0) {
      continue;
    }
    lines.push(`Q${index}: ${question}`);
    lines.push(`A${index}: ${answer}`);
    index += 1;
  }

  return lines.join('\n');
};

export const normalizeShortTermEntries = (
  entries: ShortTermEntry[]
): ShortTermEntry[] => {
  const normalized: ShortTermEntry[] = [];
  for (const entry of entries) {
    const question = entry.question.trim();
    const answer = entry.answer?.trim() ?? '';
    if (question.length === 0 && answer.length === 0) {
      continue;
    }
    normalized.push({ question, answer });
  }

  return normalized;
};

export const buildMemorySection = (chunks: MemoryChunk[]) => {
  const contents: string[] = [];
  for (const chunk of chunks) {
    contents.push(chunk.content);
  }

  return joinBlocks(contents);
};

export const joinBlocks = (blocks: string[]) => {
  const nonEmpty: string[] = [];
  for (const block of blocks) {
    if (block.length > 0) {
      nonEmpty.push(block);
    }
  }

  return nonEmpty.join('\n\n');
};
