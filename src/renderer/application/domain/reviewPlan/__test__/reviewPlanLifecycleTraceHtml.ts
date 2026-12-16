// 真实链路报告渲染器：生成无需依赖应用运行时的可读、可切换 HTML。
import type {
  ReviewPlanLifecycleTrace,
  ReviewPlanLifecycleTracePlan,
  ReviewPlanLifecycleTraceScenario,
} from './reviewPlanLifecycleTraceTypes';

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const scenarioKeyFor = (scenarioId: string): string =>
  scenarioId.startsWith('ahead-') ? scenarioId.slice('ahead-'.length) : scenarioId;

export interface ReviewPlanLifecycleTraceSummary {
  planCount: number;
  scenarioCount: number;
  assertionCount: number;
  failedAssertionCount: number;
  failedScenarioCount: number;
}

export const summarizeReviewPlanLifecycleTrace = (
  trace: ReviewPlanLifecycleTrace
): ReviewPlanLifecycleTraceSummary => {
  const assertionResults = trace.scenarios.flatMap(
    scenario => scenario.assertionResults
  );
  return {
    planCount: trace.plans.length,
    scenarioCount: trace.scenarios.length,
    assertionCount: assertionResults.length,
    failedAssertionCount: assertionResults.filter(assertion => !assertion.passed)
      .length,
    failedScenarioCount: trace.scenarios.filter(scenario =>
      scenario.assertionResults.some(assertion => !assertion.passed)
    ).length,
  };
};

const renderList = (
  values: readonly string[],
  interactive = false
): string =>
  values.length > 0
    ? values
        .map(value =>
          interactive
            ? `<button class="pill queue-pill" type="button" data-card-target="${escapeHtml(value)}">${escapeHtml(value)}</button>`
            : `<span class="pill">${escapeHtml(value)}</span>`
        )
        .join('')
    : '<span class="muted">无</span>';

const renderFlowNode = (input: {
  id: string;
  scenarioId: string;
  label: string;
  x: number;
  pass?: boolean;
}): string =>
  `<g class="node${input.pass ? ' pass' : ''}" id="${escapeHtml(input.id)}" data-scenario-target="${escapeHtml(input.scenarioId)}" tabindex="0" role="button" aria-label="查看${escapeHtml(input.label)}场景"><rect x="${input.x}" y="50" width="190" height="62" rx="10"/><text x="${input.x + 20}" y="87">${escapeHtml(input.label)}</text></g>`;

const renderLoad = (plan: ReviewPlanLifecycleTracePlan): string =>
  `<section class="load-panel" data-plan-load><div class="section-heading"><h3>创建时建议负载</h3><span>不限制复习，只用于解释每天建议完成多少</span></div><div class="load-grid">${plan.load
    .map(
      day =>
        `<article class="load-day" data-load-day="${day.day}"><strong>第 ${day.day} 天</strong><span>${escapeHtml(day.dateLabel)}</span><b>建议 ${day.suggestedCount} 张 · ${day.suggestedMinutes} 分钟</b><small>${escapeHtml(day.stageLabel)}</small><div>${renderList(day.cardIds)}</div></article>`
    )
    .join('')}</div></section>`;

const renderExam = (
  exam: NonNullable<ReviewPlanLifecycleTraceScenario['exam']>
): string =>
  `<section class="exam-summary"><div><b>考试范围：</b>${escapeHtml(exam.cardIds.join('、'))}</div><div><b>结果：</b>${escapeHtml(exam.statusLabel)} · ${escapeHtml(exam.passRateLabel)}</div></section>`;

const renderSession = (
  session: NonNullable<ReviewPlanLifecycleTraceScenario['session']>
): string =>
  `<section class="session-panel"><div class="section-heading"><h3>会话快照</h3><span class="session-lock">${session.frozen ? '队列冻结' : '队列未冻结'}</span></div><div class="session-facts"><span>模式：${escapeHtml(session.modeLabel)}</span><span>状态：${escapeHtml(session.statusLabel)}</span><span>进度：${session.currentIndex} / ${session.totalCount}</span></div><p><b>冻结顺序：</b>${escapeHtml(session.orderedCardIds.join(' → '))}</p><p><b>剩余队列：</b>${escapeHtml(session.remainingCardIds.join(' → ') || '无')}</p>${session.reinforcementLabel ? `<p class="session-note">${escapeHtml(session.reinforcementLabel)}</p>` : ''}</section>`;

const renderScenarioPane = (
  scenario: ReviewPlanLifecycleTraceScenario,
  index: number,
  activeScenarioKey: string | undefined
): string => {
  const scenarioKey = scenarioKeyFor(scenario.id);
  const active = scenarioKey === activeScenarioKey;
  const hasFailure = scenario.assertionResults.some(assertion => !assertion.passed);
  return `<section class="scenario-pane${active ? ' is-active' : ''}" data-scenario-pane data-scenario-id="${escapeHtml(scenario.id)}" data-scenario-key="${escapeHtml(scenarioKey)}" data-scenario-has-failure="${hasFailure}" data-active-scenario="${active}" aria-hidden="${!active}"${active ? '' : ' hidden'}>
  <header class="scenario-header"><div><p class="eyebrow">场景 ${index + 1} · 阶段：${escapeHtml(scenario.stageLabel)}</p><h2>${escapeHtml(scenario.title)}</h2></div><strong class="action-badge">${escapeHtml(scenario.button)}</strong></header>
  ${scenario.exam ? renderExam(scenario.exam) : ''}
  ${scenario.session ? renderSession(scenario.session) : ''}
  <div class="queue-grid">
    <section><h3>现在复习（${scenario.queues.now.length}）</h3><div>${renderList(scenario.queues.now, true)}</div></section>
    <section><h3>可提前复习（${scenario.queues.ahead.length}）</h3><div>${renderList(scenario.queues.ahead, true)}</div></section>
    <section><h3>后续排期（${scenario.queues.later.length}）</h3><div>${renderList(scenario.queues.later, true)}</div></section>
  </div>
  <div class="matrix-scroll"><table class="matrix"><thead><tr><th>卡片</th><th>阶段</th><th>优先级</th><th>掌握度</th><th>记忆状态</th><th>队列标签</th><th>建议</th><th>建议复习时间 / 排期</th><th>模式</th><th>状态</th><th>考试结果</th></tr></thead><tbody>
    ${scenario.cards
      .map(
        card =>
          `<tr class="card-row" data-card-id="${escapeHtml(card.id)}" tabindex="0" role="button" aria-label="高亮${escapeHtml(card.id)}"><th scope="row"><b>${escapeHtml(card.id)}</b></th><td>${escapeHtml(card.stageLabel)}</td><td>${escapeHtml(card.priorityLabel)}</td><td>${escapeHtml(card.rating)}</td><td>${escapeHtml(card.memory)}</td><td>${renderList(card.queueLabels)}</td><td>${escapeHtml(card.recommendation ?? '—')}</td><td>${escapeHtml(card.scheduleLabel)}</td><td>${escapeHtml(card.practiceModeLabel ?? '—')}</td><td>${escapeHtml(card.queueStateLabel)}</td><td>${escapeHtml(card.examResultLabel ?? '—')}</td></tr>`
      )
      .join('')}
  </tbody></table></div>
  <section class="assertion-panel"><h3>本场景断言</h3><ul>${scenario.assertionResults
    .map(
      assertion =>
        `<li data-assertion-status="${assertion.passed ? 'passed' : 'failed'}"><strong>${assertion.passed ? '✓' : '✕'} ${escapeHtml(assertion.label)}</strong><span>期望：${escapeHtml(assertion.expected)}</span><span>实际：${escapeHtml(assertion.actual)}</span></li>`
    )
    .join('')}</ul></section>
</section>`;
};

const renderPlanSection = (input: {
  plan: ReviewPlanLifecycleTracePlan;
  scenarios: ReviewPlanLifecycleTraceScenario[];
  activeScenarioKey: string | undefined;
}): string => {
  const hasActiveScenario = input.scenarios.some(
    scenario => scenarioKeyFor(scenario.id) === input.activeScenarioKey
  );
  return `<section class="plan-section" data-plan-id="${escapeHtml(input.plan.id)}"><header class="plan-header"><div><p class="eyebrow">计划</p><h2>${escapeHtml(input.plan.title)}</h2></div><strong>${input.plan.cardCount} 张卡 · ${input.plan.durationDays} 天 · 每日约 ${input.plan.dailyMinutes} 分钟</strong></header>${renderLoad(input.plan)}<nav class="scenario-tabs" aria-label="${escapeHtml(input.plan.title)}场景列表">${input.scenarios
    .map(
      scenario => {
        const hasFailure = scenario.assertionResults.some(
          assertion => !assertion.passed
        );
        return `<button class="scenario-tab${scenarioKeyFor(scenario.id) === input.activeScenarioKey ? ' is-active' : ''}" data-scenario-target="${escapeHtml(scenario.id)}" data-scenario-has-failure="${hasFailure}" type="button">${escapeHtml(scenario.title)}${hasFailure ? ' · 有失败' : ''}</button>`;
      }
    )
    .join('')}</nav>${input.scenarios
    .map((scenario, index) =>
      renderScenarioPane(
        scenario,
        index,
        input.activeScenarioKey
      )
    )
    .join('')}<div class="scenario-empty" data-scenario-empty aria-hidden="${hasActiveScenario}"${hasActiveScenario ? ' hidden' : ''}>当前计划没有这条分支，其他计划仍可查看。</div></section>`;
};

export const renderReviewPlanLifecycleTraceHtml = (
  trace: ReviewPlanLifecycleTrace
): string => {
  const summary = summarizeReviewPlanLifecycleTrace(trace);
  const activeScenarioKey = trace.scenarios[0]
    ? scenarioKeyFor(trace.scenarios[0].id)
    : undefined;
  const planSections = trace.plans
    .map(plan =>
      renderPlanSection({
        plan,
        scenarios: trace.scenarios.filter(scenario => scenario.planId === plan.id),
        activeScenarioKey,
      })
    )
    .join('');
  const json = JSON.stringify(trace)
    .replaceAll('&', '\\u0026')
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>复习计划真实链路测试报告</title>
<style>
:root{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;color:#e7edf2;background:#10161b}
*{scrollbar-width:none;-ms-overflow-style:none}*::-webkit-scrollbar{display:none;width:0;height:0}
body{margin:0;padding:24px;background:#10161b}.shell{max-width:1480px;margin:auto}.sub,.hint{color:#9aa9b4;font-size:13px}.hint{margin:8px 0 0}
.report-summary,.diagram,.plan-section,.scenario-pane{border:1px solid #2a3944;border-radius:12px;background:#151e25}.report-summary{padding:14px;margin:18px 0}.report-summary-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.report-summary h2{margin:0;font-size:16px}.summary-status{margin:10px 0 0;color:#a8e3c9;font-size:12px}.summary-grid{display:grid;grid-template-columns:repeat(4,minmax(110px,1fr));gap:8px;margin-top:12px}.summary-metric{border:1px solid #2a3944;border-radius:8px;padding:9px}.summary-metric span,.summary-metric b{display:block}.summary-metric span{color:#9aa9b4;font-size:11px}.summary-metric b{margin-top:3px;font-size:17px;color:#e7edf2}.report-filter{border:1px solid #8ed4f5;border-radius:7px;background:#1b3340;color:#d6eef8;padding:7px 10px;font-size:11px;cursor:pointer}.report-filter:hover,.report-filter[aria-pressed=true]{background:#28576b}.failed-empty{margin-top:12px;border:1px dashed #566b77;border-radius:8px;padding:12px;text-align:center;color:#9aa9b4;font-size:12px}.failed-empty[hidden]{display:none}.diagram{overflow:auto;padding:12px;margin:18px 0}.diagram-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 2px 10px}.diagram-tools strong{font-size:13px}.diagram-tools small{color:#9aa9b4}
svg{min-width:1100px;width:100%;height:250px}.edge{stroke:#91a4b0;stroke-width:2;fill:none;marker-end:url(#arrow)}.fail{stroke:#e06b72;stroke-dasharray:7 5}.label{fill:#9aa9b4;font:12px system-ui;cursor:pointer}.node{cursor:pointer;outline:none}.node rect{fill:#1b2932;stroke:#4a6070;stroke-width:2}.node.pass rect{stroke:#3eb487}.node text{fill:#e7edf2;font:14px system-ui;font-weight:600;pointer-events:none}.node:hover rect,.node:focus rect,.node.is-focused rect{fill:#253b49;stroke:#8ed4f5;stroke-width:3}.node.pass:hover rect,.node.pass:focus rect{stroke:#75e0b0}
.plan-section{padding:16px;margin:18px 0}.plan-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.plan-header h2{margin:4px 0;font-size:18px}.plan-header strong{color:#a8e3c9;font-size:13px}.eyebrow{margin:0;color:#9aa9b4;font-size:11px}
.section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.section-heading h3{margin:0;color:#e7edf2;font-size:13px}.section-heading span{color:#9aa9b4;font-size:11px}.load-panel,.exam-summary,.session-panel{margin-top:14px;border:1px solid #2a3944;border-radius:8px;padding:10px}.load-grid{display:grid;grid-template-columns:repeat(7,minmax(130px,1fr));gap:6px;margin-top:8px;overflow-x:auto}.load-day{min-height:102px;border:1px solid #385365;border-radius:7px;padding:7px;display:flex;flex-direction:column;gap:4px}.load-day strong{font-size:11px}.load-day span,.load-day small{color:#9aa9b4;font-size:10px}.load-day b{color:#d6e4ec;font-size:11px}.load-day .pill{font-size:10px;padding:2px 5px}
.exam-summary{display:flex;justify-content:space-between;gap:12px;color:#d6e4ec;font-size:12px}.session-facts{display:flex;gap:12px;flex-wrap:wrap;color:#d6e4ec;font-size:12px}.session-panel p{margin:7px 0 0;color:#b9cbd5;font-size:12px}.session-lock{border:1px solid #8ed4f5;border-radius:999px;color:#a8ddf4;padding:3px 7px;font-size:11px}.session-note{color:#f1ca85!important}
.scenario-tabs{display:flex;gap:6px;overflow-x:auto;padding:14px 0 10px}.scenario-tab{white-space:nowrap;border:1px solid #385365;border-radius:6px;background:#1b2932;color:#b9cbd5;padding:6px 9px;font-size:11px;cursor:pointer}.scenario-tab:hover,.scenario-tab.is-active{border-color:#8ed4f5;background:#27485b;color:#fff}.scenario-tab[hidden]{display:none}
.scenario-empty{margin-top:14px;border:1px dashed #566b77;border-radius:8px;padding:24px;text-align:center;color:#9aa9b4;font-size:13px}.scenario-empty[hidden]{display:none}
.scenario-pane{padding:16px;scroll-margin-top:16px}.scenario-pane[hidden]{display:none}.scenario-pane.is-active{border-color:#8ed4f5;box-shadow:0 0 0 2px #8ed4f522}.scenario-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.scenario-header h2{margin:4px 0 0;font-size:18px}.action-badge{white-space:nowrap;border:1px solid #3eb48755;border-radius:999px;background:#3eb48718;color:#a8e3c9;padding:6px 10px;font-size:12px}
.queue-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:16px 0}.queue-grid section{min-height:54px;border:1px solid #2a3944;border-radius:8px;padding:9px}.queue-grid h3,.assertion-panel h3{margin:0 0 6px;color:#9aa9b4;font-size:11px}.pill{display:inline-block;margin:2px 4px 2px 0;padding:3px 7px;border:1px solid #385365;border-radius:5px;color:#d6e4ec;font-size:12px}.queue-pill{font:inherit;cursor:pointer;background:#1b2932}.queue-pill:hover,.queue-pill.is-focused{border-color:#8ed4f5;background:#27485b;color:#fff}.muted{color:#768792}
.matrix-scroll{max-height:calc(100vh - 310px);overflow:auto;border:1px solid #2a3944;border-radius:8px}.matrix{width:100%;min-width:1500px;border-collapse:separate;border-spacing:0;font-size:12px}.matrix th,.matrix td{padding:8px 7px;text-align:left;border-bottom:1px solid #24323c;vertical-align:top;background:#151e25}.matrix thead th{position:sticky;top:0;z-index:2;color:#9aa9b4;background:#1a2730}.matrix thead th:first-child{left:0;z-index:3}.matrix tbody th{position:sticky;left:0;z-index:1;color:#e7edf2}.matrix code{color:#91a4b0;font-size:10px}.card-row{cursor:pointer;outline:none}.card-row:hover td,.card-row:hover th,.card-row:focus td,.card-row:focus th,.card-row.is-focused td,.card-row.is-focused th{background:#203847}.card-row.is-focused th{box-shadow:inset 3px 0 #8ed4f5}
.assertion-panel{margin-top:12px;padding:10px;border:1px solid #2a3944;border-radius:8px}.assertion-panel ul{margin:0;padding:0;list-style:none;display:grid;gap:6px}.assertion-panel li{display:grid;grid-template-columns:minmax(220px,1fr) minmax(160px,1fr) minmax(160px,1fr);gap:8px;padding:5px 7px;border-radius:5px;font-size:11px}.assertion-panel li[data-assertion-status=passed]{background:#173127;color:#a8e3c9}.assertion-panel li[data-assertion-status=failed]{background:#3a2024;color:#f2a9ad}
@media(max-width:850px){.plan-header,.scenario-header,.exam-summary,.report-summary-header{display:block}.plan-header strong,.action-badge,.report-filter{display:inline-block;margin-top:10px}.summary-grid{grid-template-columns:repeat(2,minmax(110px,1fr))}.queue-grid{grid-template-columns:1fr}.assertion-panel li{grid-template-columns:1fr}.load-grid{grid-template-columns:repeat(7,130px)}}
</style></head><body><main class="shell"><h1>复习计划真实链路测试报告</h1>
<p class="sub">真实领域服务 · 队列、阶段、FSRS、入口和会话快照</p><p class="hint">点击流程节点或计划场景切换；当前场景的卡片、队列、标签、考试结果、会话和断言始终同时可见。</p>
<section class="report-summary" data-report-summary data-failed-assertions="${summary.failedAssertionCount}" data-failed-scenarios="${summary.failedScenarioCount}"><div class="report-summary-header"><div><h2>测试概览</h2><p class="summary-status">${summary.failedAssertionCount === 0 ? '所有断言均已通过，当前报告可作为验收依据。' : `发现 ${summary.failedAssertionCount} 项失败断言，请先查看失败场景。`}</p></div><button class="report-filter" data-failed-only-toggle type="button" aria-pressed="false">仅显示失败场景</button></div><div class="summary-grid"><div class="summary-metric"><span>计划</span><b>${summary.planCount} 个</b></div><div class="summary-metric"><span>场景</span><b>${summary.scenarioCount} 个</b></div><div class="summary-metric"><span>断言</span><b>${summary.assertionCount} 项</b></div><div class="summary-metric"><span>失败断言</span><b>${summary.failedAssertionCount} 项</b></div></div><div class="failed-empty" data-failed-empty hidden>当前没有失败场景。</div></section>
<div class="diagram"><div class="diagram-tools"><strong>阶段状态与回退路径</strong><small>红色虚线：考试失败后只回到重点强化</small></div><svg viewBox="0 0 1100 250" role="img" aria-label="复习计划阶段状态图"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#91a4b0"/></marker></defs>
<path class="edge" d="M210 80 H230 M420 80 H450 M640 80 H670 M860 80 H890"/><path class="edge fail" d="M765 112 V190 H545 V112"/>
<text class="label" x="213" y="67" data-scenario-target="created" tabindex="0" role="button">创建成功</text><text class="label" x="423" y="67" data-scenario-target="baseline-again" tabindex="0" role="button">基线完成</text><text class="label" x="715" y="183" data-scenario-target="exam-failed" tabindex="0" role="button">失败卡回强化</text><text class="label" x="864" y="67" data-scenario-target="completed" tabindex="0" role="button">考试通过</text>
${renderFlowNode({ id: 'created-node', scenarioId: 'created', label: '创建计划', x: 20, pass: true })}${renderFlowNode({ id: 'baseline-node', scenarioId: 'created', label: '基线摸底', x: 230 })}${renderFlowNode({ id: 'focus-node', scenarioId: 'baseline-again', label: '重点强化', x: 450 })}${renderFlowNode({ id: 'exam-node', scenarioId: 'exam-ready', label: '模拟考试', x: 670, pass: true })}${renderFlowNode({ id: 'completed-node', scenarioId: 'completed', label: '计划已完成', x: 890, pass: true })}
</svg></div>${planSections}</main>
<script type="application/json" id="trace-data">${json}</script>
<script>
(() => {
  const all = selector => Array.from(document.querySelectorAll(selector));
  const scenarioKeyFor = id => id?.startsWith('ahead-') ? id.slice('ahead-'.length) : id;
  let failedOnly = false;
  let selectedScenarioKey;
  const updateScenarioSelection = key => {
    const activePanes = [];
    all('.plan-section').forEach(section => {
      const panes = Array.from(section.querySelectorAll('[data-scenario-pane]'));
      const activePane = panes.find(item => item.getAttribute('data-scenario-key') === key);
      panes.forEach(item => {
        const active = item === activePane;
        item.hidden = !active;
        item.setAttribute('aria-hidden', String(!active));
        item.setAttribute('data-active-scenario', String(active));
        item.classList.toggle('is-active', active);
      });
      const emptyState = section.querySelector('[data-scenario-empty]');
      if (emptyState) {
        const missing = !activePane;
        emptyState.hidden = !missing;
        emptyState.setAttribute('aria-hidden', String(!missing));
      }
      if (activePane) activePanes.push(activePane);
      Array.from(section.querySelectorAll('.scenario-tab')).forEach(item =>
        item.classList.toggle('is-active', scenarioKeyFor(item.getAttribute('data-scenario-target')) === key)
      );
    });
    all('[data-scenario-target]').forEach(item =>
      item.classList.toggle('is-focused', scenarioKeyFor(item.getAttribute('data-scenario-target')) === key)
    );
    activePanes[0]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const setActiveScenario = id => {
    selectedScenarioKey = scenarioKeyFor(id);
    if (failedOnly) {
      failedOnly = false;
      const toggle = document.querySelector('[data-failed-only-toggle]');
      toggle?.setAttribute('aria-pressed', 'false');
      all('.scenario-tab').forEach(item => item.removeAttribute('hidden'));
      all('[data-failed-empty]').forEach(item => { item.hidden = true; });
    }
    updateScenarioSelection(selectedScenarioKey);
  };
  const setFailedOnly = enabled => {
    failedOnly = enabled;
    const toggle = document.querySelector('[data-failed-only-toggle]');
    toggle?.setAttribute('aria-pressed', String(enabled));
    if (!enabled) {
      all('.scenario-tab').forEach(item => item.removeAttribute('hidden'));
      all('[data-failed-empty]').forEach(item => { item.hidden = true; });
      updateScenarioSelection(selectedScenarioKey);
      return;
    }
    const failedPanes = all('[data-scenario-pane][data-scenario-has-failure="true"]');
    all('[data-scenario-pane]').forEach(item => {
      const visible = item.getAttribute('data-scenario-has-failure') === 'true';
      item.hidden = !visible;
      item.setAttribute('aria-hidden', String(!visible));
      item.setAttribute('data-active-scenario', String(visible));
      item.classList.toggle('is-active', visible);
    });
    all('.scenario-tab').forEach(item => {
      item.hidden = item.getAttribute('data-scenario-has-failure') !== 'true';
      item.classList.remove('is-active');
    });
    all('.scenario-empty').forEach(item => { item.hidden = true; });
    all('[data-failed-empty]').forEach(item => { item.hidden = failedPanes.length > 0; });
  };
  const focusCard = id => {
    all('.card-row.is-focused,.queue-pill.is-focused').forEach(item => item.classList.remove('is-focused'));
    let firstRow;
    all('[data-scenario-pane][data-active-scenario="true"]').forEach(activePane => {
      const rows = Array.from(activePane.querySelectorAll('.card-row')).filter(item => item.getAttribute('data-card-id') === id);
      const pills = Array.from(activePane.querySelectorAll('.queue-pill')).filter(item => item.getAttribute('data-card-target') === id);
      rows.forEach(item => item.classList.add('is-focused'));
      pills.forEach(item => item.classList.add('is-focused'));
      firstRow ??= rows[0];
    });
    firstRow?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const bindKeyboard = (element, handler) => element.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); handler(); }
  });
  all('[data-scenario-target]').forEach(element => {
    const handler = () => setActiveScenario(element.getAttribute('data-scenario-target'));
    element.addEventListener('click', handler);
    bindKeyboard(element, handler);
  });
  all('[data-card-target]').forEach(element => element.addEventListener('click', () => focusCard(element.getAttribute('data-card-target'))));
  all('.card-row').forEach(element => {
    const handler = () => focusCard(element.getAttribute('data-card-id'));
    element.addEventListener('click', handler);
    bindKeyboard(element, handler);
  });
  const initialScenario = document.querySelector('[data-active-scenario="true"]')?.getAttribute('data-scenario-id');
  selectedScenarioKey = scenarioKeyFor(initialScenario);
  updateScenarioSelection(selectedScenarioKey);
  document.querySelector('[data-failed-only-toggle]')?.addEventListener('click', event => {
    const button = event.currentTarget;
    setFailedOnly(button.getAttribute('aria-pressed') !== 'true');
  });
})();
</script></body></html>`;
};
