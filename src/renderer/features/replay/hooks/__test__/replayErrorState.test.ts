import { describe, expect, it } from 'vitest';

import {
  getReplayCardErrorStatus,
} from '../replayErrorState';

describe('getReplayCardErrorStatus', () => {
  it('returns only the active card error status', () => {
    expect(
      getReplayCardErrorStatus(
        {
          'card-1': 'retryable_error',
          'card-2': 'provider_not_configured',
        },
        'card-2'
      )
    ).toBe('provider_not_configured');
  });

  it('returns null when the active card has no error', () => {
    expect(
      getReplayCardErrorStatus(
        {
          'card-1': 'retryable_error',
        },
        'card-2'
      )
    ).toBeNull();
  });
});
