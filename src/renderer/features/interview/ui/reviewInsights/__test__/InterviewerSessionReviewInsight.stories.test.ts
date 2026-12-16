import { describe, expect, it } from 'vitest';
import meta, {
  Ready,
} from '../__storybooks__/InterviewerSessionReviewInsight.stories';

describe('InterviewerSessionReviewInsight stories', () => {
  it('只暴露面试官整轮 Ready 高保真验收入口', () => {
    expect(meta.title).toBe(
      'Renderer/Interview/SessionReviewReady/Interviewer'
    );
    expect(Ready).toBeTruthy();
  });
});
