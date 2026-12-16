import { describe, expect, it } from 'vitest';
import {
  buildLeverageChartPolishPatch,
  buildQuestionHeatmapPolishPatch,
  buildTrendChartPolishPatch,
} from '../SessionReviewNextSectionPolish';

describe('整轮复盘下一段图表局部优化', () => {
  it('突出当前趋势维度并弱化其余线条和数据点', () => {
    const patch = buildTrendChartPolishPatch(
      [
        {
          name: '切题度',
          lineStyle: { color: '#2875d0', opacity: 0.38, width: 1.5 },
          data: [{ id: 'q1', itemStyle: { opacity: 0.55 } }],
        },
        {
          name: '可靠性',
          lineStyle: { color: '#24785d', opacity: 1, width: 3 },
          data: [{ id: 'q1', itemStyle: { opacity: 1 } }],
        },
      ],
      '可靠性'
    );

    expect(patch.series[0]?.lineStyle).toMatchObject({
      opacity: 0.18,
      width: 1,
    });
    expect(patch.series[0]?.data?.[0]?.itemStyle?.opacity).toBe(0.24);
    expect(patch.series[1]?.lineStyle).toMatchObject({
      opacity: 1,
      width: 2.6,
    });
    expect(patch.series[1]?.data?.[0]?.itemStyle?.opacity).toBe(1);
  });

  it('让逐题总分柱保持完整分数语义色', () => {
    const patch = buildTrendChartPolishPatch(
      [
        {
          name: '可靠性',
          type: 'line',
          data: [{ id: 'q1', name: 'Q1', value: 65 }],
        },
      ],
      '可靠性',
      {
        name: '逐题总分',
        type: 'bar',
        showBackground: true,
        data: [
          {
            id: 'q1',
            name: 'Q1',
            value: [62, 0],
            itemStyle: { color: '#8a5a11' },
          },
          {
            id: 'q2',
            name: 'Q2',
            value: [91, 1],
            itemStyle: { color: '#286348' },
          },
        ],
      }
    );

    expect(patch.xAxis).toMatchObject({ boundaryGap: true });
    expect(patch.series).toHaveLength(2);
    expect(patch.series[1]).toMatchObject({
      name: '逐题总分',
      type: 'bar',
      barGap: '-100%',
      barMaxWidth: 16,
      showBackground: false,
      label: { show: false },
      z: 0,
      data: [
        {
          id: 'q1',
          name: 'Q1',
          value: 62,
          itemStyle: { color: '#8a5a11', opacity: 1 },
        },
        {
          id: 'q2',
          name: 'Q2',
          value: 91,
          itemStyle: { color: '#286348', opacity: 1 },
        },
      ],
    });
  });

  it('在题目热力图中用边框标出当前选中题目所在行', () => {
    const patch = buildQuestionHeatmapPolishPatch(
      [
        [0, 0, 65],
        [1, 0, 55],
        [0, 1, 75],
      ],
      1,
      '#26755b',
      '#f4f5f7'
    );

    expect(patch.data[0]).toMatchObject({
      value: [0, 0, 65],
      itemStyle: { borderColor: '#f4f5f7', borderWidth: 1 },
    });
    expect(patch.data[2]).toMatchObject({
      value: [0, 1, 75],
      itemStyle: { borderColor: '#26755b', borderWidth: 2.5 },
    });
  });

  it('为杠杆散点标注维度、沿用维度色，并按本轮缺口收紧横轴', () => {
    const patch = buildLeverageChartPolishPatch(
      [
        {
          name: 'score leverage',
          data: [
            {
              id: 'relevance',
              name: '切题度',
              value: [30, 20, 7.2],
              itemStyle: { color: '#888' },
            },
            {
              id: 'clarity',
              name: '清晰度',
              value: [45, 15, 2.5],
              itemStyle: { color: '#888' },
            },
          ],
        },
      ],
      {
        relevance: '#2875d0',
        clarity: '#bf3948',
      },
      '#4b5563'
    );

    expect(patch.xAxis).toMatchObject({ max: 60 });
    expect(patch.yAxis).toMatchObject({ max: 25, interval: 5 });
    expect(patch.grid).toMatchObject({ right: 76 });
    expect(patch.series[0]?.label).toMatchObject({
      show: true,
      position: 'right',
      formatter: '{b}',
      color: '#4b5563',
    });
    expect(patch.series[0]?.labelLayout).toMatchObject({
      hideOverlap: true,
      moveOverlap: 'shiftY',
    });
    expect(patch.series[0]?.data?.[0]).toMatchObject({
      id: 'relevance',
      name: '切题度',
      value: [30, 20, 7.2],
      itemStyle: { color: '#2875d0' },
      label: { position: 'bottom' },
    });
    expect(patch.series[0]?.data?.[1]).toMatchObject({
      id: 'clarity',
      itemStyle: { color: '#bf3948' },
      label: { position: 'left' },
    });
  });
});
