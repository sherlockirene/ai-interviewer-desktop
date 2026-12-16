import { describe, expect, it } from 'vitest';

import { InterviewAiRequestState } from '../coordinator/handlers/interviewAiRequestState';

describe('InterviewAiRequestState', () => {
  it('tracks only the most recently issued request as active', () => {
    const state = new InterviewAiRequestState();

    const first = state.issueRequestId();
    const second = state.issueRequestId();

    expect(state.isRequestActive(first)).toBe(false);
    expect(state.isRequestActive(second)).toBe(true);
  });

  it('invalidates the current request when cancelled', () => {
    const state = new InterviewAiRequestState();
    const current = state.issueRequestId();

    state.cancelActiveRequest();

    expect(state.isRequestActive(current)).toBe(false);
  });
});
