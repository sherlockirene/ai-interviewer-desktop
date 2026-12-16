// @vitest-environment jsdom
// 标题动作更新或切卡父级重渲染，不应重新生成未变化的整轮图表正文。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
const bodies = vi.hoisted(() => ({
  overview: vi.fn(() => null),
  questions: vi.fn(() => null),
  dimensions: vi.fn(() => null),
  plan: vi.fn(() => null),
}));
vi.mock('../CandidateSessionReviewOverview', () => ({
  CandidateSessionReviewOverview: bodies.overview,
}));
vi.mock('../CandidateSessionQuestionReport', () => ({
  CandidateSessionQuestionReport: bodies.questions,
}));
vi.mock('../CandidateSessionDimensionReport', () => ({
  CandidateSessionDimensionReport: bodies.dimensions,
}));
vi.mock('../CandidateSessionStudyPlan', () => ({
  CandidateSessionStudyPlan: bodies.plan,
}));
import { CandidateSessionReviewInsight } from '../CandidateSessionReviewInsight';
import { candidateSessionReviewReadyFixture as fixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
let root: ReturnType<typeof createRoot>;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  vi.clearAllMocks();
});

it('只更新标题动作时复用整轮正文，报告变化仍重新渲染', () => {
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const render = (label: string, review = fixture) =>
    act(() =>
      root.render(
        <CandidateSessionReviewInsight
          review={review}
          displayModel={{ sections: [], theme: 'emerald' }}
          status="ready"
          title="整轮复盘"
          headerAction={<button type="button">{label}</button>}
        />
      )
    );
  render('重新生成');
  render('生成中');
  expect(host.textContent).toContain('生成中');
  for (const body of Object.values(bodies)) expect(body).toHaveBeenCalledOnce();
  render('新报告', { ...fixture });
  for (const body of Object.values(bodies))
    expect(body).toHaveBeenCalledTimes(2);
});
