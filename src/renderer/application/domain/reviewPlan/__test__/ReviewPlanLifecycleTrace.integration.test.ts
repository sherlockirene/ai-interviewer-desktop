// 复习计划真实链路追踪测试：用实际领域函数产出队列、阶段、按钮和可视化快照。
import 'renderer/__test__/useChineseTestLanguage';
import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createReviewPlanLifecycleTrace,
  renderReviewPlanLifecycleTraceHtml,
} from './reviewPlanLifecycleTrace';

describe('复习计划真实链路追踪', () => {
  afterAll(() => {
    const outputPath = process.env.REVIEW_PLAN_TRACE_OUTPUT;
    if (!outputPath) return;
    writeFileSync(
      outputPath,
      renderReviewPlanLifecycleTraceHtml(createReviewPlanLifecycleTrace()),
      'utf8'
    );
  });

  it('贯通创建、基线、强化、考试失败回退、再次考试和完成态', () => {
    const trace = createReviewPlanLifecycleTrace();
    const byId = new Map(trace.scenarios.map(scenario => [scenario.id, scenario]));

    expect(trace.plan).toMatchObject({
      cardCount: 5,
      durationDays: 3,
      stageDayCounts: [1, 1, 1],
    });
    expect(byId.get('created')).toMatchObject({
      stage: 'baseline',
      queues: {
        now: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'],
        ahead: [],
        later: [],
      },
      button: '开始复习',
    });
    expect(byId.get('created')?.cards).toEqual(
      ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'].map(id =>
        expect.objectContaining({
          id,
          rating: '未练习',
          memory: '新卡',
          queueLabels: ['首次复习'],
          recommendation: '建议今日完成',
          scheduleLabel: '当前阶段新卡',
          queueState: 'pending',
          practiceMode: 'scheduled',
        })
      )
    );
    expect(byId.get('baseline-again')).toMatchObject({
      stage: 'focus',
      queues: { now: ['Q1'], later: ['Q2', 'Q3', 'Q4', 'Q5'] },
      button: '继续本轮复习',
    });
    expect(byId.get('baseline-again')?.cards.find(card => card.id === 'Q1')).toMatchObject({
      queueLabels: ['阶段补强', '后续排期'],
      recommendation: '建议今日完成',
      practiceMode: 'reinforcement',
    });
    expect(
      byId
        .get('baseline-again')
        ?.cards.filter(card => card.id !== 'Q1')
    ).toEqual(
      ['Q2', 'Q3', 'Q4', 'Q5'].map(id =>
        expect.objectContaining({
          id,
          rating: '掌握',
          memory: '巩固中',
          queueLabels: ['后续排期'],
          queueState: 'pending',
          practiceMode: 'scheduled',
        })
      )
    );
    expect(byId.get('exam-ready')).toMatchObject({
      stage: 'exam',
      examCards: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'],
      queues: { now: [], ahead: [], later: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'] },
      button: '开始模拟考试',
    });
    expect(byId.get('exam-resume')).toMatchObject({
      stage: 'exam',
      examCards: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'],
      button: '继续模拟考试',
    });
    expect(byId.get('baseline-ahead')).toMatchObject({
      stage: 'baseline',
      queues: { now: [], ahead: ['Q10', 'Q11', 'Q12', 'Q13', 'Q14', 'Q15', 'Q9'] },
      button: '提前开始后续复习',
    });
    expect(byId.get('baseline-ahead-resume')).toMatchObject({
      stage: 'baseline',
      queues: { now: [], ahead: ['Q10', 'Q11', 'Q12', 'Q13', 'Q14', 'Q15', 'Q9'] },
      button: '继续后续复习',
    });
    expect(byId.get('exam-failed')).toMatchObject({
      stage: 'focus',
      queues: { now: ['Q1'], ahead: ['Q3'] },
      button: '开始复习',
    });
    expect(
      byId
        .get('exam-failed')
        ?.cards.filter(card => card.queueLabels.includes('考试未通过'))
        .map(card => card.id)
    ).toEqual(['Q1', 'Q3']);
    expect(
      byId.get('exam-failed')?.cards.map(card => ({
        id: card.id,
        queueLabels: card.queueLabels,
        recommendation: card.recommendation ?? null,
      }))
    ).toEqual([
      {
        id: 'Q1',
        queueLabels: ['考试未通过', '阶段补强', '后续排期'],
        recommendation: '建议今日完成',
      },
      { id: 'Q2', queueLabels: ['后续排期'], recommendation: null },
      {
        id: 'Q3',
        queueLabels: ['考试未通过', '阶段补强', '后续排期'],
        recommendation: '可提前复习',
      },
      { id: 'Q4', queueLabels: ['后续排期'], recommendation: null },
      { id: 'Q5', queueLabels: ['后续排期'], recommendation: null },
    ]);
    expect(byId.get('exam-recovered')).toMatchObject({
      stage: 'exam',
      examCards: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'],
      button: '开始模拟考试',
    });
    expect(byId.get('completed')).toMatchObject({
      stage: 'completed',
      button: '开始巩固练习',
      queues: { later: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'] },
    });
    expect(byId.get('completed-resume')).toMatchObject({
      stage: 'completed',
      button: '继续巩固练习',
    });
  });

  it('5 张卡和 15 张卡都走完整链路，并按卡量断言队列与入口', () => {
    const trace = createReviewPlanLifecycleTrace();
    const scenariosByPlan = new Map<string, typeof trace.scenarios>();
    for (const scenario of trace.scenarios) {
      const scenarios = scenariosByPlan.get(scenario.planId) ?? [];
      scenarios.push(scenario);
      scenariosByPlan.set(scenario.planId, scenarios);
    }
    const expectations = [
      {
        planId: 'trace-plan',
        prefix: '',
        cardIds: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'],
      },
      {
        planId: 'trace-plan-ahead',
        prefix: 'ahead-',
        cardIds: Array.from({ length: 15 }, (_, index) => `Q${index + 1}`),
      },
    ];
    const coreIds = [
      'created',
      'baseline-again',
      'exam-ready',
      'exam-resume',
      'exam-failed',
      'exam-recovered',
      'completed',
      'completed-resume',
    ];

    for (const expectation of expectations) {
      const scenarios = scenariosByPlan.get(expectation.planId) ?? [];
      const byId = new Map(scenarios.map(scenario => [scenario.id, scenario]));
      for (const id of coreIds) {
        expect(byId.has(`${expectation.prefix}${id}`)).toBe(true);
      }
      const created = byId.get(`${expectation.prefix}created`);
      const createdNow =
        expectation.cardIds.length === 15
          ? expectation.cardIds.slice(0, 8)
          : expectation.cardIds;
      const createdAhead =
        expectation.cardIds.length === 15
          ? [...expectation.cardIds.slice(9), expectation.cardIds[8]]
          : [];
      expect(created).toMatchObject({
        queues: { now: createdNow, ahead: createdAhead, later: [] },
        button: '开始复习',
      });
      const baselineAgain = byId.get(`${expectation.prefix}baseline-again`);
      expect(baselineAgain).toMatchObject({
        queues: {
          now: ['Q1'],
          ahead: [],
          later: expectation.cardIds.slice(1),
        },
        button: '继续本轮复习',
      });
      expect(baselineAgain?.session?.orderedCardIds).toEqual([
        'Q1',
        'Q1',
        ...expectation.cardIds.slice(1),
      ]);
      const examReady = byId.get(`${expectation.prefix}exam-ready`);
      expect(examReady).toMatchObject({
        examCards: expectation.cardIds,
        queues: { now: [], ahead: [], later: expectation.cardIds },
        button: '开始模拟考试',
      });
      const examResume = byId.get(`${expectation.prefix}exam-resume`);
      expect(examResume).toMatchObject({
        examCards: expectation.cardIds,
        button: '继续模拟考试',
      });
      expect(examResume?.session?.orderedCardIds).toHaveLength(
        expectation.cardIds.length
      );
      expect(new Set(examResume?.session?.orderedCardIds)).toEqual(
        new Set(expectation.cardIds)
      );
      expect(byId.get(`${expectation.prefix}exam-failed`)).toMatchObject({
        queues: {
          now: ['Q1'],
          ahead: ['Q3'],
          later: expectation.cardIds.filter(id => !['Q1', 'Q3'].includes(id)),
        },
        button: '开始复习',
      });
      expect(byId.get(`${expectation.prefix}exam-recovered`)).toMatchObject({
        examCards: expectation.cardIds,
        button: '开始模拟考试',
      });
      expect(byId.get(`${expectation.prefix}completed`)).toMatchObject({
        queues: { now: [], ahead: [], later: expectation.cardIds },
        button: '开始巩固练习',
      });
      const completedResume = byId.get(`${expectation.prefix}completed-resume`);
      expect(completedResume).toMatchObject({
        queues: { later: expectation.cardIds },
        button: '继续巩固练习',
      });
      expect(completedResume?.session?.orderedCardIds).toEqual(
        expectation.cardIds
      );
      for (const scenario of scenarios.filter(item =>
        coreIds.some(id => item.id === `${expectation.prefix}${id}`)
      )) {
        expect(scenario.cards).toHaveLength(expectation.cardIds.length);
        expect(scenario.cards.map(card => card.id)).toEqual(expectation.cardIds);
        expect(
          scenario.cards.every(
            card =>
              card.stageLabel &&
              card.priorityLabel &&
              card.queueStateLabel &&
              card.scheduleLabel
          )
        ).toBe(true);
      }
    }
  });

  it.each([
    {
      cardCount: 5,
      durationDays: 3,
      stageDayCounts: [1, 1, 1],
      dailyMinutes: 20,
    },
    {
      cardCount: 15,
      durationDays: 7,
      stageDayCounts: [4, 2, 1],
      dailyMinutes: 16,
    },
    {
      cardCount: 30,
      durationDays: 14,
      stageDayCounts: [8, 5, 1],
      dailyMinutes: 16,
    },
  ])('不同卡量和周期保留建议阶段窗口：$cardCount 张 / $durationDays 天', input => {
    const trace = createReviewPlanLifecycleTrace({
      cardCount: input.cardCount,
      durationDays: input.durationDays,
    });

    expect(trace.plan.stageDayCounts).toEqual(input.stageDayCounts);
    expect(trace.plan.baselineCardCount).toBe(input.cardCount);
    expect(trace.plan.dailyMinutes).toBe(input.dailyMinutes);
  });

  it('七天建议负载从计划创建日开始，不随报告查看日漂移', () => {
    const trace = createReviewPlanLifecycleTrace({
      cardCount: 5,
      durationDays: 3,
    });

    expect(trace.plan.load[0]).toMatchObject({
      day: 1,
      stageLabel: '基线摸底',
      cardIds: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'],
      suggestedCount: 5,
      suggestedMinutes: 20,
    });
    expect(trace.plan.load[1]).toMatchObject({
      day: 2,
      stageLabel: '重点强化',
      suggestedCount: 0,
      suggestedMinutes: 0,
    });
  });

  it('测试快照生成可切换场景的独立 HTML', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );

    expect(html).toContain('Q1');
    expect(html).toContain('Q5');
    expect(html).toContain('阶段补强');
    expect(html).toContain('考试未通过');
    expect(html).toContain('开始模拟考试');
    expect(html).toContain('开始巩固练习');
    expect(html).toContain('建议复习时间');
    expect(html).toContain('M');
    expect(html).toContain('H');
    expect(html).toContain('data-scenario-target="created"');
    expect(html).toContain('data-card-target="Q1"');
    expect(html).toContain('data-card-id="Q1"');
    expect(html).toContain('M765 112 V190 H545 V112');
    expect(html).toContain('data-scenario-pane');
    expect(html).toContain('data-active-scenario');
    expect(html).toContain('matrix-scroll');
    expect(html).toContain('scrollbar-width:none');
    expect(html).toContain('::-webkit-scrollbar');
    expect(html).toContain('setActiveScenario');
    expect(html).not.toContain('<details');
  });

  it('把内部阶段、模式和队列状态转换为中文展示', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );

    expect(html).toContain('阶段：基线摸底');
    expect(html).toContain('正式复习');
    expect(html).toContain('阶段补强');
    expect(html).toContain('待复习');
    expect(html).not.toContain('<td>scheduled</td>');
    expect(html).not.toContain('<td>reinforcement</td>');
    expect(html).not.toContain('<td>pending</td>');
    expect(html).not.toContain('场景 1 · baseline');
  });

  it('按计划从场景一开始编号，并隐藏内部卡片标识', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );
    const aheadPlan = html.slice(html.indexOf('data-plan-id="trace-plan-ahead"'));
    const flowTargets = [...html.matchAll(
      /<g class="node[^>]*" data-scenario-target="([^"]+)"/g
    )].map(match => match[1]);

    expect(aheadPlan).toContain('场景 1 · 阶段：基线摸底');
    expect(aheadPlan).toContain('场景 10 ·');
    expect(aheadPlan).not.toContain('场景 11 ·');
    expect(html).not.toMatch(/<code>card-\d+<\/code>/);
    expect(html).not.toMatch(/<code>trace-plan-stage-\d+<\/code>/);
    expect(flowTargets).toEqual([
      'created',
      'created',
      'baseline-again',
      'exam-ready',
      'completed',
    ]);
  });

  it('同一场景同时展示两个计划，便于横向对比', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );

    expect(html).toContain('data-scenario-key="created"');
    expect(html).toContain('data-scenario-key="baseline-again"');
    expect(
      (
        html.match(
          /<section class="scenario-pane[^>]*data-active-scenario="true"/g
        ) ?? []
      ).length
    ).toBe(2);
  });

  it('计划没有对比专属分支时显示明确占位', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );

    expect(html).toContain('data-scenario-empty');
    expect(html).toContain('当前计划没有这条分支');
  });

  it('按计划隔离场景并展示七天建议负载', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );

    expect(html).toContain('data-plan-id="trace-plan"');
    expect(html).toContain('data-plan-id="trace-plan-ahead"');
    expect(html).toContain('5 张卡 · 3 天');
    expect(html).toContain('15 张卡 · 7 天');
    expect(html).toContain('创建时建议负载');
    expect(html).toContain('建议 4 张 · 16 分钟');
    expect(html).toContain('data-load-day="1"');
    expect(html).toContain('data-load-day="7"');
  });

  it('展示阶段、优先级、考试范围和每卡考试结果', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );

    expect(html).toContain('阶段');
    expect(html).toContain('优先级');
    expect(html).toContain('考试范围');
    expect(html).toContain('高优先级');
    expect(html).toContain('Q1、Q2、Q3、Q4、Q5');
    expect(html).toContain('考试结果：未通过');
    expect(html).toContain('考试结果：通过');
  });

  it('展示中途退出时冻结的剩余队列和重来补队尾事实', () => {
    const html = renderReviewPlanLifecycleTraceHtml(
      createReviewPlanLifecycleTrace()
    );

    expect(html).toContain('队列冻结');
    expect(html).toContain('剩余队列');
    expect(html).toContain('重来补到队尾');
    expect(html).toContain('Q1 → Q1 → Q2');
  });

  it('考试和巩固练习中途退出都保留冻结会话快照', () => {
    const trace = createReviewPlanLifecycleTrace();
    const byId = new Map(trace.scenarios.map(scenario => [scenario.id, scenario]));

    expect(byId.get('exam-resume')?.session).toMatchObject({
      modeLabel: '模拟考试',
      frozen: true,
      remainingCardIds: expect.arrayContaining(['Q3']),
    });
    expect(byId.get('completed-resume')?.session).toMatchObject({
      modeLabel: '巩固练习',
      frozen: true,
      remainingCardIds: expect.arrayContaining(['Q4']),
    });
  });

  it('断言面板显示实际值、期望值和机器判定结果', () => {
    const trace = createReviewPlanLifecycleTrace();
    const html = renderReviewPlanLifecycleTraceHtml(trace);
    const extended = trace as typeof trace & {
      scenarios: Array<{
        assertionResults: Array<{
          actual: string;
          expected: string;
          passed: boolean;
        }>;
      }>;
    };

    expect(extended.scenarios.every(scenario =>
      scenario.assertionResults.every(assertion => assertion.passed)
    )).toBe(true);
    expect(html).toContain('期望：');
    expect(html).toContain('实际：');
    expect(html).toContain('data-assertion-status="passed"');
  });
});
