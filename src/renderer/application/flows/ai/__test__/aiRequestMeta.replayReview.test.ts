// Tests for replay-review request metadata builders.

import { describe, expect, it } from 'vitest';

import { buildReplayReviewRequestMeta } from '../aiRequestMeta';

describe('buildReplayReviewRequestMeta', () => {
  it('builds card review scope keys', () => {
    expect(
      buildReplayReviewRequestMeta({
        taskType: 'replay-card-review',
        sessionId: 'session-1',
        cardId: 'card-1',
      })
    ).toMatchObject({
      taskType: 'replay-card-review',
      scopeKey: 'replay-card-review:session:session-1:card:card-1',
      cancelPolicy: 'supersede',
    });
  });

  it('builds session review scope keys', () => {
    expect(
      buildReplayReviewRequestMeta({
        taskType: 'replay-session-review',
        sessionId: 'session-1',
      })
    ).toMatchObject({
      taskType: 'replay-session-review',
      scopeKey: 'replay-session-review:session:session-1',
      cancelPolicy: 'supersede',
    });
  });
});
