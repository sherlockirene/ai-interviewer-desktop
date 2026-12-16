// 正式复习队列的轻量时钟环；所有实例共用一个秒级时钟。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import React from 'react';
import { formatReviewPlanDateTime } from '../../model/reviewPlanModelText';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.scheduleCountdown', {
  missingCompletedSchedule: '本次完成记录缺少 FSRS 排期',
  nextReviewCountdown: '下次建议：{{schedule}} · 还剩 {{time}}',
  readyAgainNow: '已再次到达建议复习时间',
  readyCountdown: '{{time}} 后可复习',
  readyNow: '现在可复习',
  waitingForFsrs: '等待 FSRS 排期',
  days: '{{days}}天 {{time}}',
});

const formatText = (
  key: string,
  fallback: string,
  options: Record<string, unknown>
): string =>
  translateI18nText(
    'reviewPlan',
    `ui.scheduleCountdown.${key}`,
    fallback,
    options
  );

/** 订阅秒级时钟的展示组件集合。 */
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | undefined;

/** 返回对秒取整的当前时间，避免一次渲染内产生不稳定快照。 */
const getCurrentSecond = (): number => Math.floor(Date.now() / 1_000) * 1_000;

/** 在首个倒计时出现时启动时钟，在最后一个离开时释放。 */
const subscribeClock = (listener: () => void): (() => void) => {
  clockListeners.add(listener);
  if (!clockTimer) {
    clockTimer = setInterval(() => {
      for (const notify of clockListeners) notify();
    }, 1_000);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = undefined;
    }
  };
};

/** 不需要倒计时时使用的空订阅。 */
const subscribeIdle = (): (() => void) => () => undefined;

/** 仅在存在未来排期时订阅共享秒级时钟。 */
const useCountdownSecond = (enabled: boolean): number =>
  React.useSyncExternalStore(
    enabled ? subscribeClock : subscribeIdle,
    getCurrentSecond,
    getCurrentSecond
  );

/** 时钟环展示参数。 */
export interface ReviewScheduleCountdownProps {
  /** 卡片当前已经可练，或仍处于今天稍后。 */
  availability: 'ready' | 'later';
  /** 精确建议复习时间；缺失时不得推测倒计时。 */
  scheduleAt?: number;
  /** 卡片今天尚待练习，或已经完成本次正式复习。 */
  status: 'pending' | 'completed_today';
}

/** 将剩余秒数格式化为不会丢失天、时信息的紧凑文本。 */
const formatRemainingTime = (remainingSeconds: number): string => {
  const days = Math.floor(remainingSeconds / 86_400);
  const hours = Math.floor((remainingSeconds % 86_400) / 3_600);
  const minutes = Math.floor((remainingSeconds % 3_600) / 60);
  const seconds = remainingSeconds % 60;
  const time = [hours, minutes, seconds]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
  if (days > 0)
    return formatText('days', '{{days}}天 {{time}}', { days, time });
  if (hours > 0) return time;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

/** 将下次建议复习时间格式化为可直接核对的本地绝对时间。 */
const formatScheduleTime = (timestamp: number): string => {
  return formatReviewPlanDateTime(new Date(timestamp));
};

/** 使用 SVG 秒环与精确文本表达距离建议复习时间还有多久。 */
export const ReviewScheduleCountdown = ({
  availability,
  scheduleAt,
  status,
}: ReviewScheduleCountdownProps) => {
  const hasFutureSchedule =
    typeof scheduleAt === 'number' && scheduleAt > Date.now();
  const now = useCountdownSecond(hasFutureSchedule);

  if (status === 'pending' && availability === 'ready') {
    return <span data-review-schedule-state="ready">{TEXT.readyNow}</span>;
  }
  if (typeof scheduleAt !== 'number') {
    return (
      <span data-review-schedule-state="unknown">
        {status === 'completed_today'
          ? TEXT.missingCompletedSchedule
          : TEXT.waitingForFsrs}
      </span>
    );
  }

  const remainingSeconds = Math.max(0, Math.ceil((scheduleAt - now) / 1_000));
  if (remainingSeconds === 0) {
    return (
      <span data-review-schedule-state="ready">
        {status === 'completed_today' ? TEXT.readyAgainNow : TEXT.readyNow}
      </span>
    );
  }

  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const secondsInTurn = remainingSeconds % 60 || 60;
  const progress = secondsInTurn / 60;
  const urgent = remainingSeconds <= 600;
  const label =
    status === 'completed_today'
      ? formatText(
          'nextReviewCountdown',
          '下次建议：{{schedule}} · 还剩 {{time}}',
          {
            schedule: formatScheduleTime(scheduleAt),
            time: formatRemainingTime(remainingSeconds),
          }
        )
      : formatText('readyCountdown', '{{time}} 后可复习', {
          time: formatRemainingTime(remainingSeconds),
        });

  return (
    <span
      aria-label={label}
      className={`inline-flex items-center gap-1.5 tabular-nums ${urgent ? 'text-[var(--ui-status-warning)]' : status === 'completed_today' ? 'text-[var(--chart-3)]' : 'text-[var(--ui-status-info)]'}`}
      data-review-schedule-countdown
      data-review-schedule-state="countdown"
    >
      <svg
        aria-hidden="true"
        className="h-4 w-4 shrink-0 -rotate-90"
        data-review-countdown-ring
        viewBox="0 0 20 20"
      >
        <circle
          className="stroke-[var(--ui-border)]"
          cx="10"
          cy="10"
          fill="none"
          r={radius}
          strokeWidth="2"
        />
        <circle
          className="stroke-current"
          cx="10"
          cy="10"
          fill="none"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          strokeLinecap="round"
          strokeWidth="2"
        />
      </svg>
      <span>{label}</span>
    </span>
  );
};
