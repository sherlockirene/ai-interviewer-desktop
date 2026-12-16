// Journey v1 运镜锚点合同：输入、流式和结果状态必须共享同一组永久区域锚点。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { JourneyBaseline } from '../JourneyBaseline';
import type { JourneyPhase } from '../state';

const roots: ReturnType<typeof createRoot>[] = [];

const renderPhase = (phase: JourneyPhase) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(<JourneyBaseline stateId={phase} />);
  });
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('JourneyBaseline camera regions', () => {
  it('keeps resume and job regions mounted across extraction states', () => {
    for (const phase of ['session', 'resume', 'job'] as const) {
      const container = renderPhase(phase);
      expect(
        container.querySelectorAll('[data-context-camera-region="resume"]')
      ).toHaveLength(1);
      expect(
        container.querySelectorAll('[data-context-camera-region="job"]')
      ).toHaveLength(1);
    }
  });

  it('mounts every single-card review tour station exactly once', () => {
    const container = renderPhase('sessionReview');
    for (const selector of [
      '[data-candidate-review-context]',
      '[data-single-card-overview]',
      '[data-candidate-dimension-workspace]',
      '[data-full-rewrite]',
    ]) {
      expect(container.querySelectorAll(selector), selector).toHaveLength(1);
    }
  });

  it('mounts every session review tour station exactly once', () => {
    const container = renderPhase('sessionReview');
    for (const selector of [
      '[data-session-report-overview]',
      '[data-session-dimension-diagnosis]',
      '[data-session-report-conclusions]',
      '[data-session-question-report]',
      '[data-session-dimension-report]',
      '[data-session-study-plan]',
    ]) {
      expect(container.querySelectorAll(selector), selector).toHaveLength(1);
    }
  });
});
