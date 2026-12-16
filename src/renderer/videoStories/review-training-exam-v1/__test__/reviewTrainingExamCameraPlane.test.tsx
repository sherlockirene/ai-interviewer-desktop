// @vitest-environment jsdom
// E05 相机平面回归：评分栏必须随视频舞台页面一起缩放。
import 'renderer/__test__/useChineseTestLanguage';
import assert from 'node:assert/strict';
import { act, createElement } from 'react';
import { afterEach, describe, it } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { ReviewTrainingExamBaseline } from '../ReviewTrainingExamBaseline';

const roots: Root[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('E05 shared camera plane', () => {
  it('keeps the fixed rating dock inside the page zoom plane', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        createElement(ReviewTrainingExamBaseline, {
          stateId: 'baseline-practice',
          practicePhase: 'rated',
        })
      )
    );

    const page = container.querySelector<HTMLElement>(
      '[data-review-practice-page]'
    );
    const dock = container.querySelector<HTMLElement>(
      '[data-practice-rating-controls]'
    );
    assert.ok(page);
    assert.ok(dock);
    assert.equal(getComputedStyle(page).position, 'relative');
    assert.equal(getComputedStyle(dock).position, 'absolute');
  });
});
