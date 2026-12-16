// DisplayModel 紧凑布局提示在结构化卡片中的渲染测试。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import { PrimitivesStructuredInfoCard } from '../PrimitivesStructuredInfoCard';

const roots: ReturnType<typeof createRoot>[] = [];

/** 提供不含领域含义的紧凑布局 DisplayModel fixture。 */
const displayModel: DisplayModel = {
  theme: 'blue',
  layout: {
    summarySectionKeys: ['summary'],
    primaryFieldKeys: ['score', 'radar'],
    detailTabs: [
      { key: 'questions', label: '题目', sectionKeys: ['questions'] },
      { key: 'evidence', label: '证据', sectionKeys: ['evidence'] },
    ],
    narrowLayout: 'stack',
  },
  sections: [
    {
      key: 'summary',
      title: '摘要',
      fields: [
        {
          key: 'score',
          label: '总分',
          kind: 'text',
          textVariant: 'subtitle',
          value: '82',
        },
        {
          key: 'radar',
          label: '概览',
          kind: 'text',
          textVariant: 'body',
          value: '雷达图区域',
        },
      ],
    },
    {
      key: 'questions',
      title: '题目',
      fields: [
        {
          key: 'question-detail',
          label: '问题一',
          kind: 'text',
          textVariant: 'body',
          value: '题目详情',
        },
      ],
    },
    {
      key: 'evidence',
      title: '证据',
      fields: [
        {
          key: 'evidence-detail',
          label: '依据',
          kind: 'text',
          textVariant: 'body',
          value: '证据详情',
        },
      ],
    },
  ],
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('PrimitivesStructuredInfoCard compact layout', () => {
  it('常驻摘要、并排主字段并通过本地页签控制详情', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => {
      root.render(
        <PrimitivesStructuredInfoCard
          displayModel={displayModel}
          emptyState={{ title: '空', message: '无内容' }}
        />
      );
    });

    expect(container.textContent).toContain('82');
    expect(container.querySelector('[data-primary-field-grid]')).toBeTruthy();
    expect(container.textContent).toContain('题目详情');
    expect(container.textContent).not.toContain('证据详情');

    const evidenceTab = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === '证据'
    );
    act(() => evidenceTab?.click());

    expect(container.textContent).toContain('82');
    expect(container.textContent).toContain('证据详情');
    expect(container.textContent).not.toContain('题目详情');
  });
});
