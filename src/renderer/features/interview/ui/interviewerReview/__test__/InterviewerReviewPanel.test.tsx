// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from 'i18n/index';
import { InterviewerReviewPanel } from '../InterviewerReviewPanel';
import { interviewerSessionReviewReadyFixture } from '../../reviewInsights/__storybooks__/interviewerSessionReviewReadyFixtures';

type RenderResult = {
  container: HTMLDivElement;
  root: Root;
};

const mounted: RenderResult[] = [];

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

const renderReadyPanel = (
  onConfirmNextQuestion = vi.fn(),
  onRegenerateNextQuestion = vi.fn()
): RenderResult => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <InterviewerReviewPanel
        assessment={{
          status: 'ready',
          updatedAt: 20,
          result: {
            correctness: 'partial',
            score: 72,
            summary: '候选人理解基础用途，但边界不足。',
            strengths: ['能说明缓存昂贵计算'],
            weaknesses: ['缺少依赖变化说明'],
            gapAnalysis: '没有说明缓存失效和重新计算条件。',
            followUpAdvice: ['追问依赖数组变化'],
            capabilityScores: [
              {
                name: 'React 基础',
                score: 70,
                evidence: '能描述 useMemo 的基础用途。',
              },
            ],
            riskFlags: ['边界意识不足'],
            suggestedDecision: 'follow_up',
          },
        }}
        nextQuestionDraft={{
          status: 'ready',
          sourceCardId: 'card-1',
          questionText: 'useMemo 的依赖数组变化时会发生什么？',
          referenceAnswer: {
            summary: '依赖变化时重新计算。',
            keyPoints: ['依赖比较', '重新计算'],
            explanation: 'React 会比较依赖数组。',
          },
          rationale: '继续考察缓存失效边界。',
          createdAt: 10,
          updatedAt: 10,
        }}
        sessionReview={{
          status: 'ready',
          assessedCardIds: ['card-1'],
          unassessedCardIds: [],
          updatedAt: 30,
          result: {
            overallSummary: '候选人基础可用，但边界意识不足。',
            dimensionSummary: [
              {
                name: 'React 基础',
                score: 72,
                evidence: '能解释 useMemo 用途。',
              },
            ],
            strengths: ['表达清晰'],
            weaknesses: ['边界条件不足'],
            hiringRecommendation: 'mixed',
            nextRoundAdvice: ['下一轮重点追问工程实践'],
          },
        }}
        onConfirmNextQuestion={onConfirmNextQuestion}
        onRegenerateNextQuestion={onRegenerateNextQuestion}
      />
    );
  });
  const result = { container, root };
  mounted.push(result);
  return result;
};

afterEach(() => {
  for (const item of mounted.splice(0)) {
    act(() => item.root.unmount());
    item.container.remove();
  }
});

describe('InterviewerReviewPanel', () => {
  it('新版评分使用浮动出题面板并保留评分内容', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    act(() => root.render(<InterviewerReviewPanel assessment={{ version: 2, status: 'ready', updatedAt: 1, result: { correctness: 'unknown', summary: '评分结果', strengths: [], weaknesses: [], gapAnalysis: '', followUpAdvice: [], capabilityScores: [], riskFlags: [], suggestedDecision: 'follow_up' } }} nextQuestionDraft={{ status: 'ready', sourceCardId: 'card-1', origin: 'ai_recommendation', nextQuestionIntent: 'follow_up', questionText: '继续核验什么？', referenceAnswer: { summary: '明确边界', keyPoints: ['边界'], explanation: '验证边界条件。' }, rationale: '需要补充证据', evaluationFocus: ['边界'], createdAt: 1, updatedAt: 1 }} onRegenerateNextQuestion={vi.fn()} onConfirmNextQuestion={vi.fn()} />));
    expect(document.body.querySelector('[aria-label="出题助手"]')).toBeTruthy();
    expect(document.body.textContent).toContain('继续核验什么？');
    expect(container.textContent).toContain('评分结果');
    expect(container.querySelector('[data-interviewer-next-question-workbench]')).toBeNull();
  });
  it('新版评分错误态保持单列洞察布局而不回退旧版左右并列布局', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{
            version: 2,
            status: 'error',
            updatedAt: 1,
            error: {
              code: 'invalid_interviewer_assessment',
              message: '评分结果解析失败，请重试。',
              retryable: true,
            },
          }}
        />
      );
    });

    expect(container.querySelector('[data-review-insight-surface]')).toBeTruthy();
    expect(container.querySelector('[data-interviewer-card-review-header]')).toBeNull();
    expect(container.textContent).toContain('评分结果解析失败');
  });

  it('历史评分也将下一题显示为悬浮面板', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    act(() => root.render(<InterviewerReviewPanel nextQuestionDraft={{ status: 'ready', sourceCardId: 'old-card', nextQuestionIntent: 'follow_up', questionText: '历史记录中的追问', createdAt: 1, updatedAt: 1 }} />));
    expect(document.body.querySelector('[aria-label="出题助手"]')?.textContent).toContain('历史记录中的追问');
    expect(container.textContent).not.toContain('下一题草稿');
  });

  it('新版评分缺少下一题草稿时展示重新生成按钮而不是无操作错误', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    const onRegenerateNextQuestion = vi.fn();

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{
            version: 2,
            status: 'ready',
            updatedAt: 1,
            result: {
              correctness: 'unknown',
              summary: '评分已生成，但下一题草稿缺失。',
              strengths: [],
              weaknesses: [],
              gapAnalysis: '',
              followUpAdvice: [],
              capabilityScores: [],
              riskFlags: [],
              suggestedDecision: 'follow_up',
            },
          }}
          onRegenerateNextQuestion={onRegenerateNextQuestion}
        />
      );
    });

    const panel = document.body.querySelector('[aria-label="出题助手"]');
    const followUp = Array.from(panel?.querySelectorAll('button') ?? []).find(item => item.textContent?.includes('继续追问'));
    const regenerate = Array.from(panel?.querySelectorAll('button') ?? []).find(item => item.textContent?.includes('重新生成'));
    expect(panel?.textContent).toContain('暂无可用的下一题');
    act(() => followUp?.click());
    act(() => regenerate?.click());
    expect(onRegenerateNextQuestion).toHaveBeenCalledWith('follow_up', 'standard');
  });

  it('已确认草稿返回旧卡时保留内容和确认、追问、换题操作', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    const onConfirmNextQuestion = vi.fn();
    const onRegenerateNextQuestion = vi.fn();

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{
            version: 2,
            status: 'ready',
            updatedAt: 20,
            result: {
              correctness: 'partial',
              summary: '评分已完成。',
              strengths: [],
              weaknesses: [],
              gapAnalysis: '',
              followUpAdvice: [],
              capabilityScores: [],
              riskFlags: [],
              suggestedDecision: 'follow_up',
            },
          }}
          nextQuestionDraft={{
            draftId: 'next-card-1-100',
            status: 'confirmed',
            sourceCardId: 'card-1',
            confirmedCardId: 'next-next-card-1-100',
            questionText: '请继续说明缓存失效时的恢复策略。',
            rationale: '继续验证异常恢复能力。',
            evaluationFocus: ['失效检测', '恢复边界'],
            difficulty: 'intermediate',
            referenceAnswer: {
              summary: '需要覆盖失效检测、降级与恢复后的数据校验。',
              keyPoints: ['检测失效', '安全降级', '恢复校验'],
              explanation:
                '回答应说明如何发现缓存不可用，如何避免故障扩散，以及恢复后如何验证缓存与真实数据重新一致。',
            },
            createdAt: 100,
            updatedAt: 120,
          }}
          onConfirmNextQuestion={onConfirmNextQuestion}
          onRegenerateNextQuestion={onRegenerateNextQuestion}
        />
      );
    });

    expect(container.textContent).not.toContain('下一题草稿不完整');
    const panel = document.body.querySelector('[aria-label="出题助手"]');
    expect(panel?.textContent).toContain('请继续说明缓存失效时的恢复策略');
    const findButton = (text: string) => Array.from(panel?.querySelectorAll('button') ?? []).find(item => item.textContent?.includes(text));
    act(() => findButton('已确认下一题')?.click());
    act(() => findButton('继续追问')?.click());
    act(() => findButton('重新生成')?.click());
    act(() => findButton('切换话题')?.click());
    act(() => findButton('重新生成')?.click());
    expect(onConfirmNextQuestion).toHaveBeenCalledTimes(1);
    expect(onRegenerateNextQuestion).toHaveBeenNthCalledWith(1, 'follow_up', 'standard');
    expect(onRegenerateNextQuestion).toHaveBeenNthCalledWith(2, 'change_topic', 'standard');
  });

  it('真实新版评分使用五维图表、完整度和高优先级下一题布局', () => {
    const detail = {
      positiveObservation: '方向正确。',
      concern: '边界仍需核验。',
      followUpProbe: '请补充退出条件。',
      scoreRationale: '当前证据支持该分数。',
    };
    const dimensions = {
      relevance: { score: 80, evidence: '切题。', detail },
      reliability: { score: 75, evidence: '基本可信。', detail },
      coverage: { score: 65, evidence: '覆盖部分内容。', detail },
      substantiation: { score: 55, evidence: '结果证据不足。', detail },
      clarity: { score: 75, evidence: '表达清楚。', detail },
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          cardContext={{ order: 3, questionTitle: '缓存一致性设计' }}
          assessment={{
            version: 2,
            status: 'ready',
            updatedAt: 10,
            scoreProfile: {
              rubricVersion: 1,
              dimensions,
              contributions: {
                relevance: 12,
                reliability: 22.5,
                coverage: 13,
                substantiation: 11,
                clarity: 11.25,
              },
              totalScore: 70,
              scoreBand: 'partial',
            },
            scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
            insightCompleteness: { completed: 29, expected: 29, ratio: 1 },
            result: {
              correctness: 'unknown',
              summary: '回答方向可用，但关键证据仍需补齐。',
              strengths: [],
              weaknesses: [],
              gapAnalysis: '',
              followUpAdvice: [],
              capabilityScores: [],
              dimensions,
              competencySignals: [
                {
                  competency: '风险判断',
                  signal: 'mixed',
                  evidence: '有试点意识，但缺少退出条件。',
                },
              ],
              riskFlags: ['结果证据不足'],
              suggestedDecision: 'follow_up',
              decisionRationale: '继续追问可以补齐关键证据。',
            },
          }}
          nextQuestionDraft={{
            status: 'ready',
            sourceCardId: 'card-1',
            questionText: '什么情况下你会终止试点？',
            rationale: '验证风险边界。',
            evaluationFocus: ['退出条件', '回滚方案'],
            difficulty: 'intermediate',
            referenceAnswer: {
              summary: '定义退出阈值与回滚方案。',
              keyPoints: ['指标阈值', '回滚'],
              explanation: '应给出可观察信号。',
            },
            createdAt: 10,
            updatedAt: 10,
          }}
        />
      );
    });

    expect(container.querySelector('[data-interviewer-score-overview]')).toBeTruthy();
    const cardHeader = container.querySelector('[data-review-section-header]');
    expect(cardHeader?.className).toContain('sticky');
    expect(cardHeader?.textContent).toContain('面试官视角');
    expect(cardHeader?.textContent).toContain('单题评分');
    expect(cardHeader?.textContent).toContain('Q3 · 缓存一致性设计');
    expect(document.body.querySelector('[aria-label="出题助手"]')).toBeTruthy();
    expect(container.querySelector('[data-result-completeness="100"]')).toBeTruthy();
    expect(container.querySelector('[data-primitives-structured-layout]')).toBeNull();
    expect(container.textContent).toContain('总分');
    expect(container.textContent).toContain('70');
  });

  it('新版评分生成中使用洞察骨架而不是纯文字', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{ version: 2, status: 'generating', updatedAt: 1 }}
        />
      );
    });

    expect(container.querySelector('[data-review-insight-skeleton]')).toBeTruthy();
    expect(container.textContent).not.toContain('单题评分生成中...');
  });

  it('renders assessment, next question draft and session review through primitives', () => {
    const { container } = renderReadyPanel();

    expect(container.textContent).toContain('候选人理解基础用途');
    expect(container.textContent).toContain('partial');
    expect(container.textContent).toContain('72');
    expect(document.body.textContent).toContain('useMemo 的依赖数组变化');
    expect(document.body.textContent).toContain('依赖变化时重新计算');
    expect(container.textContent).toContain('候选人基础可用');
    expect(container.textContent).toContain('mixed');
    expect(
      container.querySelectorAll('[data-primitives-structured-layout]').length
    ).toBeGreaterThanOrEqual(2);
  });

  it('renders persisted session v2 result through the high-fidelity decision report', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          sessionHeaderAction={<button type="button">重新生成整轮评分</button>}
          sessionReview={{
            status: 'ready',
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
            updatedAt: 1,
            result: interviewerSessionReviewReadyFixture,
          }}
          showCardSection={false}
        />
      );
    });

    expect(
      container.querySelector('[data-interviewer-session-review]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-interviewer-session-decision-summary]')
    ).toBeTruthy();
    const sessionHeader = container.querySelector(
      '[data-review-section-header]'
    );
    expect(sessionHeader?.className).toContain('sticky');
    expect(sessionHeader?.textContent).toContain('面试官视角');
    expect(sessionHeader?.textContent).toContain('整轮评分报告');
    expect(sessionHeader?.textContent).toContain('本轮共 9 题 · 8 题纳入评分');
    expect(container.textContent).toContain('72');
    expect(container.textContent).toContain('重新生成整轮评分');
    expect(
      container.querySelector('[data-primitives-structured-layout]')
    ).toBeNull();
  });

  it('真实整轮评分入口复用已确认的密度布局与四项摘要图表', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          sessionReview={{
            status: 'ready',
            assessedCardIds: interviewerSessionReviewReadyFixture.report.aggregate.includedCardIds,
            unassessedCardIds: [],
            updatedAt: 1,
            result: interviewerSessionReviewReadyFixture,
          }}
          showCardSection={false}
        />
      );
    });

    expect(
      container.querySelector('[data-round-score-density="production"]')
    ).not.toBeNull();
    expect(container.querySelector('[data-session-density-kpis]')).not.toBeNull();
    expect(
      container.querySelectorAll('[data-session-density-metric]')
    ).toHaveLength(4);
    expect(
      container.querySelector(
        '[data-interviewer-session-overview][data-density-layout="evidence-bento"]'
      )
    ).not.toBeNull();
    expect(
      container.querySelectorAll(
        '[data-interviewer-session-overview] > [data-session-report-panel]'
      )
    ).toHaveLength(5);
    expect(
      container.querySelector('[data-interviewer-session-decision-distribution]')
    ).toBeNull();
  });

  it('places session review below card-scoped assessment and next question', () => {
    const { container } = renderReadyPanel();
    const cardSection = container.querySelector(
      '[data-interviewer-card-review-section]'
    );
    const sessionSection = container.querySelector(
      '[data-interviewer-session-review-section]'
    );

    expect(cardSection).not.toBeNull();
    expect(sessionSection).not.toBeNull();
    expect(cardSection?.compareDocumentPosition(sessionSection as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('renders session title and action in the same header row', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          showCardSection={false}
          sessionReview={{
            status: 'ready',
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
            updatedAt: 1,
            result: {
              overallSummary: '候选人基础可用。',
              dimensionSummary: [],
              strengths: [],
              weaknesses: [],
              hiringRecommendation: 'mixed',
              nextRoundAdvice: [],
            },
          }}
          sessionHeaderAction={
            <button type="button" data-test-interviewer-session-action>
              重新生成
            </button>
          }
        />
      );
    });

    const header = container.querySelector('[data-review-section-header]');
    expect(header?.textContent).toContain('面试官视角');
    expect(header?.textContent).toContain('整轮评分报告');
    expect(
      header?.querySelector('[data-test-interviewer-session-action]')
    ).not.toBeNull();
  });

  it('renders assessment title and action in the same header row', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          cardContext={{ order: 2, questionTitle: '缓存策略选择' }}
          assessment={{
            status: 'generating',
            updatedAt: 1,
          }}
          cardHeaderAction={
            <button type="button" data-test-interviewer-card-action>
              重新生成
            </button>
          }
        />
      );
    });

    const header = container.querySelector('[data-review-section-header]');
    expect(header?.textContent).toContain('面试官视角');
    expect(header?.textContent).toContain('单题评分');
    expect(header?.textContent).toContain('Q2 · 缓存策略选择');
    expect(
      header?.querySelector('[data-test-interviewer-card-action]')
    ).not.toBeNull();
  });

  it('confirms the draft and only regenerates after choosing a direction', () => {
    const confirm = vi.fn();
    const regenerate = vi.fn();
    renderReadyPanel(confirm, regenerate);
    const panel = document.body.querySelector('[aria-label="出题助手"]');
    const button = (text: string) => Array.from(panel?.querySelectorAll('button') ?? []).find(item => item.textContent?.includes(text));
    act(() => button('切换话题')?.click());
    expect(regenerate).not.toHaveBeenCalled();
    act(() => button('重新生成')?.click());
    expect(regenerate).toHaveBeenCalledWith('change_topic', 'standard');
    act(() => button('确认下一题')?.click());
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('offers next-question regeneration for a retryable draft error', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    const onRegenerateNextQuestion = vi.fn();

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{
            status: 'ready',
            updatedAt: 2,
            result: {
              correctness: 'good',
              score: 95,
              summary: '回答正确。',
              strengths: [],
              weaknesses: [],
              gapAnalysis: '',
              followUpAdvice: [],
              capabilityScores: [],
              riskFlags: [],
              suggestedDecision: 'follow_up',
            },
          }}
          nextQuestionDraft={{
            status: 'error',
            sourceCardId: 'card-1',
            createdAt: 2,
            updatedAt: 2,
            error: {
              code: 'invalid_next_question_draft',
              message: '下一题生成失败',
              retryable: true,
            },
          }}
          onRegenerateNextQuestion={onRegenerateNextQuestion}
        />
      );
    });

    const panel = document.body.querySelector('[aria-label="出题助手"]');
    const button = (text: string) => Array.from(panel?.querySelectorAll('button') ?? []).find(item => item.textContent?.includes(text));
    expect(panel?.textContent).toContain('下一题生成失败');
    expect(button('确认下一题')?.disabled).toBe(true);
    act(() => button('切换话题')?.click());
    act(() => button('重新生成')?.click());
    expect(onRegenerateNextQuestion).toHaveBeenCalledWith('change_topic', 'standard');
  });

  it('does not offer regeneration for a non-retryable draft error', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          nextQuestionDraft={{
            status: 'error',
            sourceCardId: 'card-1',
            createdAt: 2,
            updatedAt: 2,
            error: {
              code: 'invalid_next_question_draft',
              message: '下一题生成失败',
              retryable: false,
            },
          }}
          onRegenerateNextQuestion={vi.fn()}
        />
      );
    });

    expect(
      container.querySelector('[data-interviewer-regenerate-next-question]')
    ).toBeNull();
  });

  it('renders generating and error states', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{ status: 'generating', updatedAt: 1 }}
          nextQuestionDraft={{
            status: 'generating',
            sourceCardId: 'card-1',
            createdAt: 1,
            updatedAt: 1,
          }}
          sessionReview={{
            status: 'generating',
            assessedCardIds: [],
            unassessedCardIds: [],
            updatedAt: 1,
          }}
        />
      );
    });
    expect(container.textContent).toContain('单题评分生成中');
    expect(document.body.textContent).toContain('正在准备下一题');
    expect(container.textContent).toContain('整轮评价生成中');

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{
            status: 'error',
            updatedAt: 2,
            error: {
              code: 'provider_error',
              message: '单题评分失败',
              retryable: true,
            },
          }}
          nextQuestionDraft={{
            status: 'error',
            sourceCardId: 'card-1',
            createdAt: 2,
            updatedAt: 2,
            error: {
              code: 'provider_error',
              message: '下一题生成失败',
              retryable: true,
            },
          }}
          sessionReview={{
            status: 'error',
            assessedCardIds: [],
            unassessedCardIds: [],
            updatedAt: 2,
            error: {
              code: 'provider_error',
              message: '整轮评价失败',
              retryable: true,
            },
          }}
        />
      );
    });
    expect(container.textContent).toContain('单题评分失败');
    expect(document.body.textContent).toContain('下一题生成失败');
    expect(container.textContent).toContain('整轮评价失败');
    expect(container.textContent).toContain('错误码：provider_error');
  });

  it('renders empty state when there is no interviewer review data', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(<InterviewerReviewPanel />);
    });

    expect(container.querySelectorAll('[data-interviewer-review-state="empty"]')).toHaveLength(2);
  });

  it('评分尚未生成时复用完整空态，并显示面试官视角', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    act(() => root.render(<InterviewerReviewPanel cardHeaderAction={<button>生成评分</button>} sessionHeaderAction={<button>生成整轮评分</button>} />));
    expect(container.querySelectorAll('[data-interviewer-review-state="empty"]')).toHaveLength(2);
    expect(container.textContent).toContain('面试官视角');
    expect(container.textContent).toContain('还没有可展示的评分');
  });

  it('shows stale warnings while preserving assessment and session results', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <InterviewerReviewPanel
          assessment={{
            status: 'stale',
            inputHash: 'old-card-hash',
            updatedAt: 2,
            result: {
              correctness: 'partial',
              summary: '仍应展示的旧单题评分',
              strengths: [],
              weaknesses: [],
              gapAnalysis: '',
              followUpAdvice: [],
              capabilityScores: [],
              riskFlags: [],
              suggestedDecision: 'follow_up',
            },
          }}
          sessionReview={{
            status: 'stale',
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
            updatedAt: 2,
            result: {
              overallSummary: '仍应展示的旧整轮评分',
              dimensionSummary: [],
              strengths: [],
              weaknesses: [],
              hiringRecommendation: 'mixed',
              nextRoundAdvice: [],
            },
          }}
        />
      );
    });

    expect(container.textContent).toContain('评分已过期');
    expect(container.textContent).toContain(
      '部分单题内容已变化，请重新生成'
    );
    expect(container.textContent).toContain('仍应展示的旧单题评分');
    expect(container.textContent).toContain('仍应展示的旧整轮评分');
  });
});
