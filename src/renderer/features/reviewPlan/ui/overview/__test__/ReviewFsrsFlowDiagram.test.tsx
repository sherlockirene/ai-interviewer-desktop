// FSRS 排期流程图的静态渲染回归：关键节点、四级自评分支、阶段闸门、
// 完成终点、达标条件与记忆状态色带必须齐备，且公共连线启用流动动画。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ReviewFsrsFlowDiagram } from '../ReviewFsrsFlowDiagram';

const roots: ReturnType<typeof createRoot>[] = [];

const renderDiagram = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<ReviewFsrsFlowDiagram />));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.replaceChildren();
});

describe('ReviewFsrsFlowDiagram', () => {
  it('SVG 的半透明边界独立声明，不向 CSS 变量拼接十六进制后缀', () => {
    const container = renderDiagram();
    for (const element of container.querySelectorAll('[fill], [stroke]')) {
      for (const name of ['fill', 'stroke']) {
        expect(element.getAttribute(name) ?? '').not.toMatch(/var\([^)]*\)[\da-f]{2}/i);
      }
    }
    expect(container.querySelector('[stroke-opacity]')).not.toBeNull();
    expect(container.querySelector('[fill-opacity]')).not.toBeNull();
  });
  it('以带无障碍标签的单张 SVG 呈现', () => {
    const container = renderDiagram();
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label') ?? '').toContain('FSRS');
  });

  it('呈现主流程节点与自评决策', () => {
    const text = renderDiagram().textContent ?? '';
    for (const label of [
      '新卡入池',
      '读取记忆状态',
      '到期进队列',
      '作答',
      '揭晓',
    ]) {
      expect(text).toContain(label);
    }
    expect(text).toContain('自评决定正式排期');
    expect(text).toContain('尚无记忆状态');
    expect(text).toContain('按原因、到期、优先级排序');
  });

  it('呈现四级自评分支及其排期去向', () => {
    const text = renderDiagram().textContent ?? '';
    for (const label of ['重来', '困难', '掌握', '轻松']) {
      expect(text).toContain(label);
    }
    for (const direction of [
      '正式排期最早',
      '缩短正式间隔',
      '标准间隔巩固',
      '显著延长间隔',
    ]) {
      expect(text).toContain(direction);
    }
    expect(text).toContain('后续按记忆状态动态调整');
    expect(text).not.toContain('计一次 lapse');
    expect(text).not.toContain('→ 巩固中');
  });

  it('在同一流程图中呈现混合排期的首次时间节点与一次补救回环', () => {
    const container = renderDiagram();
    const svg = container.querySelector('svg');
    const text = svg?.textContent ?? '';

    for (const label of ['D0', 'D+1', 'D+2', 'D+3', 'D+8']) {
      expect(text).toContain(label);
    }
    expect(text).toContain('首次新卡 · 标准强度参考');
    expect(text).toContain('本轮补救一次');
    expect(text).toContain('不改正式到期');
    expect(
      svg?.querySelector('[data-fsrs-reinforcement-edge]')
    ).not.toBeNull();
    expect(
      svg?.querySelector('[data-fsrs-formal-schedule]')
    ).not.toBeNull();
    expect(
      svg
        ?.querySelector('[data-fsrs-reinforcement-edge]')
        ?.getAttribute('d')
    ).toBe(
      'M44,252 L37,252 Q30,252 30,245 L30,129 Q30,122 37,122 L451,122 Q458,122 458,115 L458,96'
    );
  });

  it('呈现阶段闸门、后续阶段、巩固期及完成或延长分支', () => {
    const text = renderDiagram().textContent ?? '';
    expect(text).toContain('阶段成功条件');
    expect(text).toContain('全部满足？');
    for (const condition of [
      '练习次数',
      '连续掌握',
      'AI 均分',
      '到期完成率',
      '覆盖率',
    ]) {
      expect(text).toContain(condition);
    }
    expect(text).toContain('解锁下一阶段');
    expect(text).toContain('全部主阶段达标');
    expect(text).toContain('进入记忆巩固期');
    expect(text).toContain('等待正式到期');
    expect(text).toContain('未到结束日 · 继续等待');
    expect(text).toContain('卡片到期 · 回到正式队列');
    expect(text).toContain('完成计划');
    expect(text).toContain('延长计划');
    expect(text).toContain('每个阶段只评估计划配置的条件');
  });

  it('阶段推进从菱形端点以正交圆角线连接后续阶段和巩固期', () => {
    const container = renderDiagram();
    expect(
      container
        .querySelector('[data-fsrs-next-stage-edge]')
        ?.getAttribute('d')
    ).toBe('M652,548 L722,548');
    expect(
      container
        .querySelector('[data-fsrs-consolidation-edge]')
        ?.getAttribute('d')
    ).toBe('M548,600 L548,648');
  });

  it('巩固期等待正式到期并在到期后回到正式队列', () => {
    const container = renderDiagram();
    const consolidation = container.querySelector(
      '[data-fsrs-consolidation-node] rect'
    );
    const wait = container.querySelector('[data-fsrs-consolidation-wait] rect');
    expect(consolidation?.getAttribute('x')).toBe('426');
    expect(consolidation?.getAttribute('y')).toBe('648');
    expect(wait?.getAttribute('x')).toBe('456');
    expect(wait?.getAttribute('y')).toBe('738');
    expect(
      container
        .querySelector('[data-fsrs-consolidation-loop]')
        ?.getAttribute('d')
    ).toBe('M456,768 L29,768 Q22,768 22,761 L22,548');
    expect(
      container
        .querySelector('[data-fsrs-queue-return-trunk]')
        ?.getAttribute('d')
    ).toBe(
      'M22,548 L22,37 Q22,30 29,30 L452,30 Q458,30 458,36 L458,42'
    );
  });

  it('未达标说明位于阶段成功条件菱形左侧且不遮挡节点', () => {
    const label = renderDiagram().querySelector(
      '[data-fsrs-unmet-label] text'
    );
    expect(label?.getAttribute('x')).toBe('34');
  });

  it('呈现未达标回环与记忆状态色带', () => {
    const text = renderDiagram().textContent ?? '';
    expect(text).toContain('按 FSRS 排期再次进入队列');
    for (const state of ['新卡', '学习中', '巩固中', '再学习']) {
      expect(text).toContain(state);
    }
  });

  it('公共连线启用流动虚线动画', () => {
    const container = renderDiagram();
    const animatedEdges = container.querySelectorAll('.fsrs-flow-edge');
    // 主流程 5 段 + 分叉主干/总线/4 支线 + 汇聚 4 支线/左右总线/落入写回
    // + 写回入闸门 + 回环 + 完成，公共连线应达到较高数量。
    expect(animatedEdges.length).toBeGreaterThanOrEqual(18);
    const loopEdge = container.querySelector('.fsrs-flow-edge-slow');
    expect(loopEdge).not.toBeNull();
  });
});
