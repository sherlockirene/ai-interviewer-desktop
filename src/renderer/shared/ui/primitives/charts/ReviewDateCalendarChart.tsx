// 用 ECharts 月历格标记实际复习日和下一次排期日。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';

export interface ReviewDateCalendarChartProps {
  ariaLabel: string;
  completedAtLabel: string;
  completedAtTimestamp: number;
  completedLabel: string;
  nextReviewLabel: string;
  nextReviewAtTimestamp: number;
  nextLabel: string;
  dayNameMap?: readonly string[];
  height?: number;
}

interface CalendarEvent {
  id: 'completed' | 'next';
  label: string;
  dateLabel: string;
  timestamp: number;
  tone: 'info' | 'success';
}

interface LocalDateParts {
  day: string;
  dateKey: string;
}

interface CalendarDay {
  day: string;
  dateKey: string;
  isWeekend: boolean;
}

/** ECharts calendar 按本地日历定位，时间标签仍保留调用方格式。 */
const getLocalDateParts = (timestamp: number): LocalDateParts => {
  const date = new Date(timestamp);
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return {
    day,
    dateKey: `${date.getFullYear()}-${month}-${day}`,
  };
};

const getMonthKey = (dateKey: string): string => dateKey.slice(0, 7);

const getCalendarDays = (monthKey: string): CalendarDay[] => {
  const [year, month] = monthKey.split('-').map(Number);
  const dayCount = new Date(year, month, 0).getDate();
  return Array.from({ length: dayCount }, (_, index) => {
    const dayNumber = index + 1;
    const weekday = new Date(year, month - 1, dayNumber).getDay();
    return {
      day: `${dayNumber}`,
      dateKey: `${monthKey}-${`${dayNumber}`.padStart(2, '0')}`,
      isWeekend: weekday === 0 || weekday === 6,
    };
  });
};

const formatMonthLabel = (monthKey: string): string => {
  const [year, month] = monthKey.split('-');
  return `${year}.${month}`;
};

const getEventMarkers = (events: Array<CalendarEvent & LocalDateParts>) => {
  const markers = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const sameDayEvents = markers.get(event.dateKey) ?? [];
    sameDayEvents.push(event);
    markers.set(event.dateKey, sameDayEvents);
  }

  return [...markers.entries()].map(([dateKey, sameDayEvents]) => ({
    dateKey,
    day: `${Number(dateKey.slice(-2))}`,
    events: sameDayEvents,
    hasCompleted: sameDayEvents.some(event => event.id === 'completed'),
    hasNext: sameDayEvents.some(event => event.id === 'next'),
  }));
};

/** 同月合并为一张月历；跨月时只并排显示两个相关月份。 */
export const ReviewDateCalendarChart: React.FC<
  ReviewDateCalendarChartProps
> = ({
  ariaLabel,
  completedAtLabel,
  completedAtTimestamp,
  completedLabel,
  height = 92,
  dayNameMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  nextLabel,
  nextReviewAtTimestamp,
  nextReviewLabel,
}) => {
  const events: CalendarEvent[] = [
    {
      id: 'completed',
      label: completedLabel,
      dateLabel: completedAtLabel,
      timestamp: completedAtTimestamp,
      tone: 'info',
    },
    {
      id: 'next',
      label: nextLabel,
      dateLabel: nextReviewLabel,
      timestamp: nextReviewAtTimestamp,
      tone: 'success',
    },
  ];
  const eventDates = events.map(event => ({
    ...event,
    ...getLocalDateParts(event.timestamp),
  }));
  const months = [
    ...new Set(eventDates.map(event => getMonthKey(event.dateKey))),
  ];
  const hasMultipleMonths = months.length > 1;

  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 160,
      aria: { enabled: true },
      calendar: months.map((range, index) => ({
        range,
        orient: 'vertical',
        left: hasMultipleMonths ? (index === 0 ? '2%' : '52%') : 'center',
        top: 4,
        cellSize: hasMultipleMonths ? [18, 15] : [32, 20],
        dayLabel: {
          show: true,
          firstDay: 1,
          nameMap: dayNameMap,
          color: 'var(--ui-text-secondary)',
          fontSize: hasMultipleMonths ? 9 : 10,
          margin: 4,
          position: 'start',
        },
        monthLabel: { show: false },
        yearLabel: { show: false },
        splitLine: { show: false },
        itemStyle: {
          color: 'transparent',
          borderColor: 'transparent',
          borderWidth: 0,
        },
      })),
      series: months.flatMap((month, calendarIndex) => {
        const calendarDays = getCalendarDays(month);
        const calendarEvents = getEventMarkers(
          eventDates.filter(event => getMonthKey(event.dateKey) === month)
        );
        const cellSize = hasMultipleMonths ? [18, 15] : [32, 20];
        const eventSize = hasMultipleMonths ? 12 : 17;

        return [
          {
            id: `calendar-day-labels-${calendarIndex}`,
            type: 'scatter' as const,
            coordinateSystem: 'calendar' as const,
            calendarIndex,
            symbol: 'rect',
            symbolSize: cellSize,
            itemStyle: { color: 'transparent' },
            label: {
              show: true,
              position: 'inside',
              color: 'var(--ui-text-subtle)',
              fontSize: hasMultipleMonths ? 9 : 10,
              fontWeight: 500,
            },
            data: calendarDays.map(({ day, dateKey, isWeekend }) => ({
              name: day,
              value: [dateKey, 0],
              label: {
                show: true,
                formatter: day,
                color: isWeekend
                  ? 'var(--ui-text-subtle)'
                  : 'var(--ui-text-secondary)',
              },
            })),
          },
          {
            id: `calendar-events-${calendarIndex}`,
            type: 'scatter' as const,
            coordinateSystem: 'calendar' as const,
            calendarIndex,
            symbol: 'circle',
            symbolSize: eventSize,
            z: 2,
            emphasis: { scale: false },
            data: calendarEvents.map(event => ({
              id: event.events.map(item => item.id).join('-'),
              name: event.events.map(item => item.label).join(' / '),
              value: [event.dateKey, 1],
              itemStyle: {
                color:
                  event.hasNext && !event.hasCompleted
                    ? 'var(--ui-status-success)'
                    : 'var(--ui-status-info)',
                borderColor: `var(--ui-status-${event.hasNext ? 'success' : 'info'})`,
                borderWidth: event.hasNext && event.hasCompleted ? 2 : 0,
              },
              label: {
                show: true,
                position: 'inside',
                formatter: event.day,
                color: 'var(--ui-surface-base)',
                fontSize: hasMultipleMonths ? 8 : 9,
                fontWeight: 700,
              },
            })),
          },
        ];
      }),
      tooltip: { show: false },
    }),
    [eventDates, hasMultipleMonths, months]
  );

  return (
    <div className="min-h-0 flex-1 pt-1" data-review-date-calendar-chart>
      <div className="grid grid-cols-2 gap-2" data-calendar-event-labels>
        {events.map(event => (
          <div
            className="flex min-w-0 flex-col gap-0.5"
            data-calendar-event={event.id}
            key={event.id}
          >
            <span className="flex items-center gap-1 text-[length:var(--ui-font-size-10px)] leading-3 text-[var(--ui-text-subtle)]">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  event.tone === 'success'
                    ? 'bg-[var(--ui-status-success)]'
                    : 'bg-[var(--ui-status-info)]'
                }`}
              />
              {event.label}
            </span>
            <span className="truncate pl-2.5 text-[length:var(--ui-font-size-10px)] font-medium tabular-nums text-[var(--ui-text-secondary)]">
              {event.dateLabel}
            </span>
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        className={`grid ${hasMultipleMonths ? 'grid-cols-2' : 'grid-cols-1'} pt-1`}
        data-calendar-month-labels
      >
        {months.map(month => (
          <span
            className="text-center text-[length:var(--ui-font-size-10px)] font-semibold tabular-nums leading-4 tracking-wide text-[var(--ui-text-secondary)]"
            data-calendar-month-label={month}
            key={month}
          >
            {formatMonthLabel(month)}
          </span>
        ))}
      </div>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={events.map(event => ({
          label: `${event.label} · ${event.dateLabel}`,
          value: 1,
        }))}
        height={height}
        option={option}
      />
    </div>
  );
};
