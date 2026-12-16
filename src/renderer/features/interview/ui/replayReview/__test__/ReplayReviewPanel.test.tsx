// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import i18n from 'i18n/index';
import { mergeCardReviewReady } from 'renderer/application/domain/replay/review/reviewMetadata';
import { ReplayReviewPanel } from '../ReplayReviewPanel';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';

type RenderResult = {
  container: HTMLDivElement;
  root: Root;
};

const mounted: RenderResult[] = [];

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

const renderPanel = (): RenderResult => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <ReplayReviewPanel
        cardReview={{
          status: 'ready',
          intent: '考察 React 状态边界',
          expectedCapabilities: ['组件状态', '全局状态'],
          reviewFocus: '区分局部状态和跨页面状态',
          priority: 'high',
          candidateAssessment: {
            correctness: 'partial',
            strengths: ['能说明 useState'],
            weaknesses: ['没有说明跨组件共享状态'],
            gapAnalysis: '回答覆盖了局部状态，遗漏全局状态场景。',
            improvementAdvice: ['补充 Context 或状态管理库的适用场景'],
          },
        }}
        sessionReview={{
          status: 'ready',
          unreviewedCardIds: ['card-2'],
          result: {
            overallSummary: '整体需要加强状态管理边界判断。',
            capabilityThemes: ['React', '架构判断'],
            strengths: ['表达清晰'],
            weaknesses: ['边界条件不足'],
            priorityCards: [
              {
                cardId: 'card-1',
                reason: '优先补齐状态管理边界',
                reviewFocus: '复习状态边界',
                priority: 'high',
              },
            ],
            nextStudyPlan: ['复盘状态管理题'],
          },
        }}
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

describe('ReplayReviewPanel', () => {
  it('renders v2 session metadata through the approved high-fidelity report', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          showCardSection={false}
          sessionHeaderAction={<button type="button">重新生成整轮</button>}
          sessionReview={{
            version: 2,
            status: 'ready',
            result: candidateSessionReviewReadyFixture,
          }}
        />
      );
    });

    expect(container.querySelector('[data-session-report-overview]')).toBeTruthy();
    expect(container.querySelector('[data-session-study-plan]')).toBeTruthy();
    const header = container.querySelector('[data-review-section-header]');
    expect(header?.className).toContain('sticky');
    expect(header?.textContent).toContain('面试者视角');
    expect(header?.textContent).toContain('整轮复盘报告');
    expect(header?.textContent).toContain('本轮共 9 题 · 已聚合 8 题');
    expect(container.textContent).toContain('综合分');
    expect(container.textContent).toContain('重新生成整轮');
    expect(container.querySelector('[data-primitives-structured-layout]')).toBeNull();
  });

  it('keeps the v2 report layout visible when the session result is stale', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          showCardSection={false}
          sessionReview={{
            version: 2,
            status: 'stale',
            result: candidateSessionReviewReadyFixture,
          }}
        />
      );
    });

    expect(container.querySelector('[data-session-report-overview]')).toBeTruthy();
    expect(container.textContent).toContain('结果已过期');
  });

  it('renders v2 ready metadata through the approved candidate single-card insight UI', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    const dimensions = {
      relevance: {
        score: 80,
        evidence: '回答围绕问题核心展开。',
        detail: {
          strength: '主题明确。',
          gap: '职责不清。',
          improvementAction: '先说明个人职责。',
          rewriteExample: '我负责推动双方形成共同目标。',
        },
      },
      reliability: { score: 75, evidence: '主要判断前后一致。', detail: {} },
      coverage: { score: 65, evidence: '遗漏结果和复盘。', detail: {} },
      substantiation: { score: 55, evidence: '缺少事实证据。', detail: {} },
      clarity: { score: 75, evidence: '表达基本有序。', detail: {} },
    };

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardContext={{ order: 3, questionTitle: '缓存一致性设计' }}
          cardHeaderAction={<button type="button">重新生成</button>}
          cardReview={
            {
              version: 2,
              status: 'ready',
              inputCompleteness: 'with_candidate_answer',
              intent: '考察协作推进能力',
              expectedCapabilities: ['目标对齐'],
              dimensions,
              overall: {
                summary: '方向正确，但证据和闭环不足。',
                fullRewriteExample: '我负责推动双方对齐目标，并通过试点验证方案。',
              },
              reviewFocus: '补齐结果证据',
              priority: 'high',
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
              insightCompleteness: { completed: 10, expected: 26, ratio: 10 / 26 },
            }
          }
          showSessionSection={false}
        />
      );
    });

    expect(container.querySelector('[data-single-card-overview]')).toBeTruthy();
    const header = container.querySelector('[data-review-section-header]');
    expect(header?.className).toContain('sticky');
    expect(header?.textContent).toContain('面试者视角');
    expect(header?.textContent).toContain('单题复盘');
    expect(header?.textContent).toContain('Q3 · 缓存一致性设计');
    expect(container.querySelector('[data-total-score]')?.textContent).toContain('70');
    expect(container.textContent).toContain('方向正确，但证据和闭环不足');
    expect(container.textContent).toContain('我负责推动双方对齐目标');
    expect(container.textContent).toContain('重新生成');
  });

  it('keeps useful v2 partial insight in the ready layout without inventing a total score', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardReview={
            {
              version: 2,
              status: 'stale',
              inputCompleteness: 'with_candidate_answer',
              dimensions: {
                relevance: {
                  score: 70,
                  evidence: '能够回应问题主题。',
                  detail: { improvementAction: '开头先明确目标。' },
                },
              },
              overall: { summary: '当前模型只返回了部分诊断。' },
              scoringCompleteness: { completed: 1, expected: 5, ratio: 0.2 },
              insightCompleteness: { completed: 2, expected: 26, ratio: 2 / 26 },
            }
          }
          showSessionSection={false}
        />
      );
    });

    expect(container.querySelector('[data-single-card-overview]')).toBeTruthy();
    expect(container.textContent).toContain('暂时无法可靠生成总分');
    expect(container.textContent).toContain('能够回应问题主题');
    expect(container.textContent).toContain('开头先明确目标');
    expect(container.textContent).toContain('结果已过期');
  });

  it('标量分数恢复后展示总分和图表，并在详情原位提示洞察缺失', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });
    const cardReview = mergeCardReviewReady(
      {},
      {
        inputHash: 'score-only',
        inputCompleteness: 'with_candidate_answer',
        generatedAt: 300,
        result: {
          intent: '',
          expectedCapabilities: [],
          dimensions: {
            relevance: { score: 95 },
            reliability: { score: 90 },
            coverage: { score: 85 },
            substantiation: { score: 75 },
            clarity: { score: 80 },
          },
          overall: {
            summary: '回答方向正确，但缺少技术细节。',
            fullRewriteExample: '先给出方案，再解释取舍和实施边界。',
          },
          reviewFocus: '补充实施细节。',
        },
      }
    ).review;

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardReview={cardReview}
          showSessionSection={false}
        />
      );
    });

    expect(container.querySelector('[data-total-score]')?.textContent).toContain(
      '85'
    );
    expect(container.querySelector('[data-radar-empty]')).toBeNull();
    expect(container.textContent).not.toContain('暂时无法可靠生成总分');
    expect(container.textContent).toContain('维度洞察暂不完整');
    expect(container.textContent).toContain('洞察完整度 10%');
  });

  it('renders card and session review summaries', () => {
    const { container } = renderPanel();

    expect(container.textContent).toContain('考察 React 状态边界');
    expect(container.textContent).toContain('partial');
    expect(container.textContent).toContain('组件状态');
    expect(container.textContent).toContain('high');
    expect(container.textContent).toContain('回答覆盖了局部状态');
    expect(container.textContent).toContain('没有说明跨组件共享状态');
    expect(container.textContent).toContain('整体需要加强状态管理边界判断');
    expect(container.textContent).toContain('React');
    expect(container.textContent).toContain('表达清晰');
    expect(container.textContent).toContain('复盘状态管理题');
    expect(container.textContent).toContain('card-2');
    expect(container.textContent).toContain('card-1');
  });

  it('places session review below the active card review', () => {
    const { container } = renderPanel();
    const cardSection = container.querySelector('[data-replay-card-review-section]');
    const sessionSection = container.querySelector(
      '[data-replay-session-review-section]'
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
        <ReplayReviewPanel
          showCardSection={false}
          sessionReview={{
            status: 'ready',
            result: {
              overallSummary: '整场复盘摘要',
              capabilityThemes: [],
              strengths: [],
              weaknesses: [],
              priorityCards: [],
              nextStudyPlan: [],
            },
          }}
          sessionHeaderAction={
            <button type="button" data-test-session-review-action>
              重新生成
            </button>
          }
        />
      );
    });

    const header = container.querySelector('[data-review-section-header]');
    expect(header?.textContent).toContain('面试者视角');
    expect(header?.textContent).toContain('整轮复盘报告');
    expect(
      header?.querySelector('[data-test-session-review-action]')
    ).not.toBeNull();
  });

  it('uses the shared insight placeholder while session review is generating', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          showCardSection={false}
          sessionReview={{ status: 'generating' }}
        />
      );
    });

    expect(container.querySelector('[data-review-insight-skeleton]')).toBeTruthy();
    expect(container.textContent).toContain('整轮复盘报告');
  });

  it('renders card title and action in the same header row', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardContext={{ order: 2, questionTitle: '缓存策略选择' }}
          cardReview={{
            status: 'ready',
            intent: '考察缓存',
            expectedCapabilities: [],
            reviewFocus: '复习缓存',
            priority: 'medium',
          }}
          cardHeaderAction={
            <button type="button" data-test-card-review-action>
              重新生成
            </button>
          }
        />
      );
    });

    const header = container.querySelector('[data-review-section-header]');
    expect(header?.textContent).toContain('面试者视角');
    expect(header?.textContent).toContain('单题复盘');
    expect(header?.textContent).toContain('Q2 · 缓存策略选择');
    expect(header?.querySelector('[data-test-card-review-action]')).not.toBeNull();
  });

  it('renders ready review results through shared structured display primitives', () => {
    const { container } = renderPanel();

    expect(
      container.querySelectorAll('[data-primitives-structured-layout]').length
    ).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('[data-chips-layout]')).toBeTruthy();
    expect(container.querySelector('[data-list-layout]')).toBeTruthy();
  });

  it('renders card review generation and error states', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardReview={{
            status: 'generating',
          }}
        />
      );
    });
    expect(container.textContent).toContain('单题复盘');
    expect(container.textContent).toContain('正在生成');
    expect(
      container.querySelector('[data-review-insight-skeleton]')
    ).toBeTruthy();

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardReview={{
            status: 'error',
            error: {
              code: 'provider_error',
              message: '复盘生成失败',
              retryable: true,
            },
          }}
        />
      );
    });
    expect(container.textContent).toContain('复盘生成失败');
    expect(
      container.querySelector('[data-candidate-review-state="error"]')
    ).toBeTruthy();
    expect(container.textContent).toContain('请求详情：复盘生成失败');
    expect(container.querySelector('[data-candidate-review-error-code]')).toBeNull();
    expect(container.querySelector('[data-replay-review-error-code]')).toBeNull();
  });

  it('没有单卡复盘结果时展示新的空态，并保留生成入口', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardHeaderAction={
            <button data-test-card-review-action type="button">
              开始生成复盘
            </button>
          }
          cardContext={{ order: 3, questionTitle: '缓存策略选择' }}
          sessionReview={undefined}
        />
      );
    });

    expect(
      container.querySelector('[data-candidate-review-state="empty"]')
    ).toBeTruthy();
    expect(container.textContent).toContain('还没有可展示的复盘');
    expect(container.querySelector('[data-test-card-review-action]')).toBeTruthy();
    expect(container.querySelector('[data-structured-info-card]')).toBeNull();
  });

  it('整轮复盘错误态使用统一状态组件，不再渲染旧的裸错误文本', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          sessionReview={{
            status: 'error',
            error: {
              code: 'provider_error',
              message: '模型未生成有效的本轮复盘，请重试或更换模型。',
              retryable: true,
            },
          }}
          showCardSection={false}
        />
      );
    });

    const text = container.textContent ?? '';
    expect(text).toContain('模型未生成有效的本轮复盘，请重试或更换模型。');
    expect(
      text.match(/模型未生成有效的本轮复盘，请重试或更换模型。/g)
    ).toHaveLength(1);
    expect(
      container.querySelector(
        '[data-candidate-review-state="error"][data-candidate-review-scope="session"]'
      )
    ).toBeTruthy();
    expect(
      container.querySelector('[data-candidate-review-error-message]')
    ).toBeTruthy();
    expect(container.querySelector('[data-replay-review-error-code]')).toBeNull();
  });

  it('单卡已有结果失败时继续展示旧内容，并提供重试与恢复动作', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardReview={{
            version: 2,
            status: 'ready',
            inputCompleteness: 'with_candidate_answer',
            inputHash: 'old-hash',
            intent: '旧的考察意图',
            expectedCapabilities: ['旧能力'],
            dimensions: {},
            overall: { summary: '旧的可用复盘内容' },
            reviewFocus: '旧复习重点',
            priority: 'medium',
            attempt: {
              /** 中文：模拟旧结果之上的本次失败尝试。 */
              status: 'error',
              inputHash: 'new-hash',
              inputCompleteness: 'with_candidate_answer',
              error: {
                code: 'provider_error',
                message: '本次生成失败',
                retryable: true,
              },
            },
          }}
          cardRecoveryActions={{
            retry: (
              <button data-review-recovery-retry type="button">
                重试
              </button>
            ),
            restore: (
              <button data-review-recovery-restore type="button">
                使用旧结果
              </button>
            ),
          }}
          showSessionSection={false}
        />
      );
    });

    expect(container.querySelector('[data-review-recovery-notice]')).toBeTruthy();
    expect(container.textContent).toContain('旧的可用复盘内容');
    expect(container.textContent).toContain('本次生成失败');
    expect(container.querySelector('[data-candidate-review-state="error"]')).toBeNull();
    expect(container.querySelector('[data-review-recovery-retry]')).toBeTruthy();
    expect(container.querySelector('[data-review-recovery-restore]')).toBeTruthy();
  });

  it('没有旧结果的错误态同时提供重试和返回空态动作', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardReview={{
            status: 'error',
            error: {
              code: 'provider_error',
              message: '本次生成失败',
              retryable: true,
            },
          }}
          cardRecoveryActions={{
            retry: (
              <button data-review-recovery-retry type="button">
                重试
              </button>
            ),
            restore: (
              <button data-review-recovery-restore type="button">
                返回空态
              </button>
            ),
          }}
          showSessionSection={false}
        />
      );
    });

    expect(container.querySelector('[data-candidate-review-state="error"]')).toBeTruthy();
    expect(container.querySelector('[data-review-recovery-retry]')).toBeTruthy();
    expect(container.querySelector('[data-review-recovery-restore]')).toBeTruthy();
  });

  it('整轮已有结果失败时复用同一套保留结果提示和恢复动作', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          sessionReview={{
            version: 2,
            status: 'ready',
            result: candidateSessionReviewReadyFixture,
            attempt: {
              /** 中文：模拟整轮旧报告存在但本次更新失败。 */
              status: 'error',
              error: {
                code: 'provider_error',
                message: '整轮更新失败',
                retryable: true,
              },
            },
          }}
          sessionRecoveryActions={{
            retry: (
              <button data-review-recovery-retry type="button">
                重试整轮
              </button>
            ),
            restore: (
              <button data-review-recovery-restore type="button">
                保留旧报告
              </button>
            ),
          }}
          showCardSection={false}
        />
      );
    });

    expect(container.querySelector('[data-session-report-overview]')).toBeTruthy();
    expect(container.querySelector('[data-review-recovery-notice]')).toBeTruthy();
    expect(container.textContent).toContain('整轮更新失败');
    expect(container.querySelector('[data-review-recovery-retry]')).toBeTruthy();
    expect(container.querySelector('[data-review-recovery-restore]')).toBeTruthy();
  });

  it('explains that performance assessment is unavailable without candidate answer', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ container, root });

    act(() => {
      root.render(
        <ReplayReviewPanel
          cardReview={{
            status: 'ready',
            intent: '考察缓存边界',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存场景',
            priority: 'medium',
          }}
        />
      );
    });

    expect(container.textContent).toContain('未提供实际回答');
  });
});
