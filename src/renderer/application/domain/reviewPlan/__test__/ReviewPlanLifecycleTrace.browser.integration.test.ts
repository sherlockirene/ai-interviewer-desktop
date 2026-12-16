// 在真实 DOM 中验证独立 HTML 报告的场景切换和卡片定位交互。
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  createReviewPlanLifecycleTrace,
  renderReviewPlanLifecycleTraceHtml,
} from './reviewPlanLifecycleTrace';

const createDom = () =>
  new JSDOM(
    renderReviewPlanLifecycleTraceHtml(createReviewPlanLifecycleTrace()),
    {
      runScripts: 'dangerously',
      beforeParse(window: Window & typeof globalThis) {
        window.HTMLElement.prototype.scrollIntoView = () => undefined;
      },
    }
  );

describe('复习计划链路 HTML 报告真实交互', () => {
  it('流程节点具有唯一身份并对应正确场景，点击失败回退和队列卡片能切换并定位详情', () => {
    const dom = createDom();
    const nodes = dom.window.document.querySelectorAll('g.node');
    const baselineNode = nodes.item(1);
    const focusNode = nodes.item(2);

    expect([...nodes].map(node => node.getAttribute('id'))).toEqual([
      'created-node',
      'baseline-node',
      'focus-node',
      'exam-node',
      'completed-node',
    ]);
    expect(new Set([...nodes].map(node => node.getAttribute('id'))).size).toBe(
      nodes.length
    );
    expect(baselineNode.getAttribute('data-scenario-target')).toBe('created');
    expect(focusNode.getAttribute('data-scenario-target')).toBe('baseline-again');
    baselineNode.dispatchEvent(
      new dom.window.MouseEvent('click', { bubbles: true })
    );
    expect(
      dom.window.document.querySelector(
        '[data-scenario-pane][data-active-scenario="true"]'
      )?.getAttribute('data-scenario-id')
    ).toBe('created');

    const failedLabel = dom.window.document.querySelector(
      'text[data-scenario-target="exam-failed"]'
    );
    failedLabel?.dispatchEvent(
      new dom.window.MouseEvent('click', { bubbles: true })
    );
    const activePane = dom.window.document.querySelector(
      '[data-scenario-pane][data-active-scenario="true"]'
    );
    expect(activePane?.getAttribute('data-scenario-id')).toBe('exam-failed');

    const failedCard = activePane?.querySelector(
      '.queue-pill[data-card-target="Q1"]'
    );
    failedCard?.dispatchEvent(
      new dom.window.MouseEvent('click', { bubbles: true })
    );
    expect(
      activePane?.querySelector('.card-row[data-card-id="Q1"]')?.classList
    ).toContain('is-focused');
  });

  it('报告在英文运行环境下仍固定中文，并显示可核对的自检摘要', () => {
    const dom = createDom();
    const summary = dom.window.document.querySelector('[data-report-summary]');

    expect(summary?.getAttribute('data-failed-assertions')).toBe('0');
    expect(summary?.textContent).toContain('测试概览');
    expect(summary?.textContent).toContain('失败断言');
    expect(summary?.textContent).toContain('0 项');
    expect(dom.window.document.body.textContent).toContain('开始模拟考试');
    expect(dom.window.document.body.textContent).not.toContain('Start mock exam');
    expect(dom.window.document.body.textContent).not.toContain('Stage reinforcement');
  });

  it('失败筛选只保留含失败断言的场景，并可恢复全部场景', () => {
    const trace = createReviewPlanLifecycleTrace();
    const failedTrace = {
      ...trace,
      scenarios: trace.scenarios.map((scenario, index) =>
        index === 0
          ? {
              ...scenario,
              assertionResults: [
                ...scenario.assertionResults,
                {
                  label: '示例失败',
                  expected: '通过',
                  actual: '失败',
                  passed: false,
                },
              ],
            }
          : scenario
      ),
    };
    const dom = new JSDOM(renderReviewPlanLifecycleTraceHtml(failedTrace), {
      runScripts: 'dangerously',
      url: 'http://localhost/review-plan-lifecycle.html',
      beforeParse(window: Window & typeof globalThis) {
        window.HTMLElement.prototype.scrollIntoView = () => undefined;
      },
    });
    const toggle = dom.window.document.querySelector(
      '[data-failed-only-toggle]'
    ) as HTMLButtonElement | null;

    expect(toggle).not.toBeNull();
    toggle?.click();
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(
      dom.window.document.querySelectorAll(
        '[data-scenario-pane][data-scenario-has-failure="false"][hidden]'
      ).length
    ).toBeGreaterThan(0);
    expect(
      (dom.window.document.querySelector('[data-failed-empty]') as HTMLElement)
        ?.hidden
    ).toBe(true);

    toggle?.click();
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(dom.window.document.querySelectorAll('.scenario-tab[hidden]').length).toBe(
      0
    );
    expect(
      dom.window.document.querySelectorAll(
        '[data-scenario-pane][data-active-scenario="true"]'
      ).length
    ).toBe(2);
  });
});
