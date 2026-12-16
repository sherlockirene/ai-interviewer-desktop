import { describe, expect, it } from 'vitest';
import * as aiAppExports from '../index';

describe('application/ai public exports', () => {
  it('exposes UnifiedAiRequestOrchestrator as the only public request entry', () => {
    expect('UnifiedAiRequestOrchestrator' in aiAppExports).toBe(true);
  });

  it('does not expose business application services from the low-level ai index', () => {
    expect('InterviewAnswerApplicationService' in aiAppExports).toBe(false);
  });
});
