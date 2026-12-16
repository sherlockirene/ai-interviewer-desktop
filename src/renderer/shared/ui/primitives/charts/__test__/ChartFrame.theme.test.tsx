// @vitest-environment jsdom
// 在 ECharts 与浏览器样式边界验证主题更新，不替换真实 ChartFrame。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { chart, initialize } = vi.hoisted(() => {
  const chart = { setOption: vi.fn(), dispose: vi.fn(), on: vi.fn(), off: vi.fn() };
  return { chart, initialize: vi.fn(() => chart) };
});
vi.mock('echarts/core', () => ({ init: initialize, use: vi.fn() }));
import { ChartFrame } from '../ChartFrame';
import { ScoreBarChart } from '../ScoreBarChart';

/** 当前测试挂载的根节点，保证每项测试清理实例和监听器。 */
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  // 样式边界单独验证；帧队列使用 viewport 测试的受控 RAF。
  vi.stubGlobal('requestAnimationFrame', undefined);
  vi.clearAllMocks();
  // jsdom 不计算自定义属性继承；仅替代浏览器这一边界，使用真实祖先样式。
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => ({
    getPropertyValue: (name: string) => {
      for (let node: Element | null = element; node; node = node.parentElement) {
        const value = (node as HTMLElement).style.getPropertyValue(name);
        if (value) return value;
      }
      return '';
    },
    get fontFamily() {
      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = (node as HTMLElement).style;
        const value = style.getPropertyValue('--font-sans') || style.fontFamily;
        if (value) return value;
      }
      return '';
    },
  }) as CSSStyleDeclaration);
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('未单独配色的图表提示层也消费中央弹层色，保留调用方 formatter', () => {
  const scope = document.createElement('div');
  scope.style.setProperty('--ui-surface-popover', '#fcfcfd');
  scope.style.setProperty('--ui-border', '#d8d8df');
  scope.style.setProperty('--ui-text-primary', '#242429');
  document.body.append(scope);
  root = createRoot(scope);
  const formatter = vi.fn(() => '内容');
  const option = Object.freeze({ tooltip: Object.freeze({ trigger: 'axis', formatter }), series: [] });
  act(() => root.render(<ChartFrame ariaLabel="默认提示层" option={option} fallbackItems={[]} />));
  expect(chart.setOption.mock.calls.at(-1)?.[0].tooltip).toMatchObject({ backgroundColor: '#fcfcfd', borderColor: '#d8d8df', textStyle: { color: '#242429' }, formatter, trigger: 'axis' });
  expect(option.tooltip).toEqual({ trigger: 'axis', formatter });
});

it('解析显式颜色角色，切换祖先主题不重建实例、不触发业务点击', async () => {
  const scope = document.createElement('div');
  scope.style.setProperty('--ui-text-primary', '#222222');
  document.body.append(scope);
  root = createRoot(scope);
  const selected = vi.fn();
  const formatter = vi.fn(() => 'var(--ui-text-primary)');
  const data = Object.freeze([{ id: 'score', value: 80 }]);
  const option = Object.freeze({
    title: { text: 'var(--ui-text-primary)', textStyle: { color: 'var(--ui-text-primary)' } },
    series: [{ type: 'bar', data, itemStyle: { color: 'var(--ui-text-primary)' } }],
    tooltip: { formatter },
  });
  act(() => root.render(<ChartFrame ariaLabel="主题图表" option={option} fallbackItems={[]} onDataSelect={selected} />));
  const first = chart.setOption.mock.calls.at(-1)?.[0];
  expect(first.title.textStyle.color).toBe('#222222');
  expect(first.title.text).toBe('var(--ui-text-primary)');
  expect(first.series[0].data).toBe(data);
  expect(first.tooltip.formatter).toBe(formatter);
  expect(option.series[0].itemStyle.color).toBe('var(--ui-text-primary)');
  const host = scope.querySelector('[data-chart-frame]');
  await act(async () => {
    scope.style.setProperty('--ui-text-primary', '#eeeeee');
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(chart.setOption.mock.calls.at(-1)?.[0].title.textStyle.color).toBe('#eeeeee');
  expect(scope.querySelector('[data-chart-frame]')).toBe(host);
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(chart.dispose).not.toHaveBeenCalled();
  expect(selected).not.toHaveBeenCalled();
  const calls = chart.setOption.mock.calls.length;
  await act(async () => {
    document.body.setAttribute('data-other-state', 'updated');
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(chart.setOption).toHaveBeenCalledTimes(calls);
});

it('自定义绘制只解析绘制结果颜色，保留函数参数和业务文本', () => {
  const scope = document.createElement('div');
  scope.style.setProperty('--ui-status-success', '#246b55');
  document.body.append(scope);
  root = createRoot(scope);
  const renderItem = vi.fn(() => ({ type: 'line', style: { stroke: 'var(--ui-status-success)' } }));
  act(() => root.render(<ChartFrame ariaLabel="自定义图表" option={{ series: [{ type: 'custom', renderItem }] }} fallbackItems={[]} />));
  const render = chart.setOption.mock.calls.at(-1)?.[0].series[0].renderItem;
  const params = { dataIndex: 1 };
  const api = {};
  expect(render(params, api).style.stroke).toBe('#246b55');
  expect(renderItem).toHaveBeenCalledWith(params, api);
});

it('图表文字跟随界面字体与字号比例，且不改写业务数据', () => {
  const scope = document.createElement('div');
  scope.style.setProperty('--font-sans', '"Avenir Next", sans-serif');
  scope.style.setProperty('--ui-font-scale', '1.3');
  document.body.append(scope);
  root = createRoot(scope);
  const data = [{ id: 'relevance', label: '切题度', fontSize: 3 }];
  const option = {
    textStyle: { color: '#222222' },
    legend: { textStyle: { color: '#444444', fontSize: 9 } },
    yAxis: { axisLabel: { color: '#555555', fontSize: 10 } },
    series: [{ label: { show: true, fontSize: 9 }, data }],
  };

  act(() =>
    root.render(
      <ChartFrame ariaLabel="字体适配图表" option={option} fallbackItems={[]} />
    )
  );

  const rendered = chart.setOption.mock.calls.at(-1)?.[0];
  expect(rendered.textStyle).toMatchObject({
    fontFamily: '"Avenir Next", sans-serif',
    fontSize: 15.6,
  });
  expect(rendered.legend.textStyle).toMatchObject({
    fontFamily: '"Avenir Next", sans-serif',
    fontSize: 11.7,
  });
  expect(rendered.yAxis.axisLabel.fontSize).toBe(13);
  expect(rendered.series[0].label.fontSize).toBeCloseTo(11.7);
  expect(rendered.series[0].data).toBe(data);
  expect(data[0].fontSize).toBe(3);
  expect(option.legend.textStyle.fontSize).toBe(9);
  expect(scope.querySelector('[data-chart-frame]')?.parentElement?.classList.contains('ui-font-scale-fixed')).toBe(false);
});

it('运行中切换界面字体或字号时原地更新图表，不重建实例', async () => {
  const scope = document.createElement('div');
  scope.style.setProperty('--font-sans', '"Avenir Next", sans-serif');
  scope.style.setProperty('--ui-font-scale', '1');
  document.body.append(scope);
  root = createRoot(scope);
  act(() =>
    root.render(
      <ChartFrame
        ariaLabel="热切换字体图表"
        option={{ legend: { textStyle: { fontSize: 10 } }, series: [] }}
        fallbackItems={[]}
      />
    )
  );
  const firstOption = chart.setOption.mock.calls.at(-1)?.[0];
  expect(firstOption.legend.textStyle.fontFamily).toBe('"Avenir Next", sans-serif');
  const initialCallCount = chart.setOption.mock.calls.length;

  await act(async () => {
    scope.style.setProperty('--font-sans', '"Futura", sans-serif');
    scope.style.setProperty('--ui-font-scale', '1.2');
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  const updatedOption = chart.setOption.mock.calls.at(-1)?.[0];
  expect(chart.setOption).toHaveBeenCalledTimes(initialCallCount + 1);
  expect(updatedOption.legend.textStyle).toMatchObject({
    fontFamily: '"Futura", sans-serif',
    fontSize: 12,
  });
  expect(updatedOption.textStyle.fontSize).toBe(14.4);
  expect(initialize).toHaveBeenCalledTimes(1);
});

it('真实评分条消费所在作用域的色表，其他作用域变化不引发重绘', async () => {
  const scope = document.createElement('div');
  const otherScope = document.createElement('div');
  scope.style.setProperty('--ui-status-success', '#286348');
  scope.style.setProperty('--ui-surface-popover', '#fcfcfd');
  scope.style.setProperty('--ui-text-primary', '#242428');
  document.body.append(scope, otherScope);
  root = createRoot(scope);
  act(() => root.render(<ScoreBarChart ariaLabel="真实评分" items={[{ id: 'strong', label: '表达', value: 95 }]} />));
  const option = chart.setOption.mock.calls.at(-1)?.[0];
  expect(option.series[0].data[0]).toMatchObject({ id: 'strong', value: 95, itemStyle: { color: '#286348' } });
  expect(option.tooltip.backgroundColor).toBe('#fcfcfd');
  expect(option.tooltip.textStyle.color).toBe('#242428');
  const calls = chart.setOption.mock.calls.length;
  await act(async () => {
    otherScope.style.setProperty('--ui-status-success', '#9acdaf');
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(chart.setOption).toHaveBeenCalledTimes(calls);
  await act(async () => {
    scope.style.setProperty('--ui-status-success', '#9acdaf');
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(chart.setOption.mock.calls.at(-1)?.[0].series[0].data[0].itemStyle.color).toBe('#9acdaf');
});

it('图表新增热度语义色后可解析所在主题的颜色值', () => {
  const scope = document.createElement('div');
  scope.style.setProperty('--ui-chart-heat-high', '#5b96ad');
  document.body.append(scope);
  root = createRoot(scope);
  act(() =>
    root.render(
      <ChartFrame
        ariaLabel="高热度日历"
        option={{
          visualMap: {
            pieces: [
              { value: 2, color: 'var(--ui-chart-heat-high)' },
            ],
          },
          series: [],
        }}
        fallbackItems={[]}
      />
    )
  );
  expect(
    chart.setOption.mock.calls.at(-1)?.[0].visualMap.pieces[0].color
  ).toBe('#5b96ad');
});
