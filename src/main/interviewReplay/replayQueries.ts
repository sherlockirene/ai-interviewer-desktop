// SQL update builders for interview replay storage.

import type {
  InterviewCardUpdate,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import { mergeCardMetadata } from './replayMetadata';
import { normalizeTags } from './replayNormalize';

// Represents a generated SQL update statement payload.
export type UpdateStatement = {
  sets: string[];
  values: Array<string | number | null>;
};

// Builds SQL update clauses for session patches.
export const buildSessionUpdate = (
  patch: InterviewSessionUpdate
): UpdateStatement | null => {
  const sets: string[] = [];
  const values: Array<string | number | null> = [];

  if (patch.title !== undefined) {
    sets.push('title = ?');
    values.push(patch.title);
  }
  if (patch.description !== undefined) {
    sets.push('description = ?');
    values.push(patch.description);
  }
  if (patch.interviewer !== undefined) {
    sets.push('interviewer = ?');
    values.push(patch.interviewer);
  }
  if (patch.endedAt !== undefined) {
    sets.push('endedAt = ?');
    values.push(patch.endedAt ?? null);
  }
  if (patch.tags !== undefined) {
    sets.push('tags = ?');
    values.push(JSON.stringify(normalizeTags(patch.tags)));
  }
  if (patch.metadata !== undefined) {
    sets.push('metadata = ?');
    values.push(JSON.stringify(patch.metadata ?? {}));
  }

  if (sets.length === 0) {
    return null;
  }

  return { sets, values };
};

// Builds SQL update clauses for card patches.
export const buildCardUpdate = (
  patch: InterviewCardUpdate,
  currentMetadata?: Record<string, unknown>
): UpdateStatement | null => {
  const sets: string[] = [];
  const values: Array<string | number | null> = [];
  const nextMetadata = mergeCardMetadata(
    currentMetadata,
    patch.metadata,
    patch.keyPoints,
    patch.explanation,
    patch.reasoning
  );

  if (patch.questionText !== undefined) {
    sets.push('questionText = ?');
    values.push(patch.questionText);
  }
  if (patch.answerText !== undefined) {
    sets.push('answerText = ?');
    values.push(patch.answerText ?? null);
  }
  if (patch.summary !== undefined) {
    sets.push('summary = ?');
    values.push(patch.summary ?? null);
  }
  if (patch.tags !== undefined) {
    sets.push('tags = ?');
    values.push(JSON.stringify(normalizeTags(patch.tags)));
  }
  if (patch.inputImages !== undefined) {
    sets.push('inputImages = ?');
    values.push(patch.inputImages ? JSON.stringify(patch.inputImages) : null);
  }
  if (patch.finalTokenUsage !== undefined) {
    sets.push('finalTokenUsage = ?');
    values.push(
      patch.finalTokenUsage ? JSON.stringify(patch.finalTokenUsage) : null
    );
  }
  if (patch.provider !== undefined) {
    sets.push('provider = ?');
    values.push(patch.provider ? JSON.stringify(patch.provider) : null);
  }
  if (patch.model !== undefined) {
    sets.push('model = ?');
    values.push(patch.model ?? null);
  }
  if (patch.performance !== undefined) {
    sets.push('performance = ?');
    values.push(patch.performance ? JSON.stringify(patch.performance) : null);
  }
  const shouldUpdateMetadata =
    patch.keyPoints !== undefined ||
    patch.explanation !== undefined ||
    patch.reasoning !== undefined ||
    patch.metadata !== undefined;
  if (shouldUpdateMetadata) {
    sets.push('metadata = ?');
    values.push(nextMetadata ? JSON.stringify(nextMetadata) : null);
  }

  if (sets.length === 0) {
    return null;
  }

  return { sets, values };
};
