import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runAiTaskExecutionCleanup } from '../aiTaskExecutionCleanup';

const logPipelinePhase = vi.hoisted(() => vi.fn());

vi.mock('../aiTaskSelection', async () => {
  const actual = await vi.importActual<
    typeof import('../aiTaskSelection')
  >('../aiTaskSelection');
  return {
    ...actual,
    logPipelinePhase,
  };
});

describe('aiTaskExecutionCleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears request context for the scope and logs cleanup', () => {
    const requestManager = {
      clearRequestContext: vi.fn(),
      releaseRequest: vi.fn(),
    };
    const requestRecord = {
      scopeKey: 'answer:card-1',
      controller: new AbortController(),
      requestContext: null,
    };

    runAiTaskExecutionCleanup({
      requestManager: requestManager as never,
      requestRecord,
    });

    expect(requestManager.clearRequestContext).toHaveBeenCalledWith(
      requestRecord
    );
    expect(requestManager.releaseRequest).toHaveBeenCalledWith(requestRecord);
    expect(logPipelinePhase).toHaveBeenCalledWith('request_cleanup', {
      requestActive: false,
    });
  });
});
