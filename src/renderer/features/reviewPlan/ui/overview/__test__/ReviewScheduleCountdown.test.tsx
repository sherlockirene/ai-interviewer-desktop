// 正式复习队列时钟环的秒级刷新与不同排期状态语义测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewScheduleCountdown } from '../ReviewScheduleCountdown';

const roots: ReturnType<typeof createRoot>[] = [];

const renderCountdowns = (
  /** 需要同时展示的倒计时组件。 */ children: ReactNode
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(children));
  return container;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-07-26T10:00:00+08:00'));
});

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('ReviewScheduleCountdown', () => {
  it('今天稍后的卡片按秒减少并使用一个共享时钟驱动多个圆环', () => {
    const scheduleAt = Date.now() + 65_000;
    const container = renderCountdowns(
      <>
        <ReviewScheduleCountdown
          availability="later"
          scheduleAt={scheduleAt}
          status="pending"
        />
        <ReviewScheduleCountdown
          availability="later"
          scheduleAt={scheduleAt}
          status="pending"
        />
      </>
    );

    expect(container.textContent).toContain('01:05 后可复习');
    expect(container.querySelectorAll('[data-review-countdown-ring]')).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(1);

    act(() => vi.advanceTimersByTime(1_000));

    expect(container.textContent).toContain('01:04 后可复习');
  });

  it('已进入现在复习的卡片停止倒计时并明确表示建议时间而非失效时间', () => {
    const container = renderCountdowns(
      <ReviewScheduleCountdown
        availability="ready"
        scheduleAt={Date.now() - 30_000}
        status="pending"
      />
    );

    expect(container.textContent).toContain('现在可复习');
    expect(container.querySelector('[data-review-countdown-ring]')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('今日已完成的卡片显示 FSRS 下次建议复习倒计时', () => {
    const container = renderCountdowns(
      <ReviewScheduleCountdown
        availability="ready"
        scheduleAt={Date.now() + 3_661_000}
        status="completed_today"
      />
    );

    expect(container.textContent).toContain(
      '下次建议：7 月 26 日 11:01 · 还剩 01:01:01'
    );
    expect(container.querySelector('[data-review-countdown-ring]')).toBeTruthy();
  });

  it('完成卡的下次建议时间已再次到达时不再显示零倒计时', () => {
    const container = renderCountdowns(
      <ReviewScheduleCountdown
        availability="ready"
        scheduleAt={Date.now() - 1_000}
        status="completed_today"
      />
    );

    expect(container.textContent).toContain('已再次到达建议复习时间');
    expect(container.querySelector('[data-review-countdown-ring]')).toBeNull();
  });

  it('没有精确时间时不伪造倒计时', () => {
    const container = renderCountdowns(
      <ReviewScheduleCountdown
        availability="ready"
        status="completed_today"
      />
    );

    expect(container.textContent).toContain('本次完成记录缺少 FSRS 排期');
    expect(container.querySelector('[data-review-countdown-ring]')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
