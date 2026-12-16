// FSRS 排期说明卡片：标题 + 单张连通流程图 + 重要边界，默认折叠仅留标题与副标题。
import { createI18nTextProxy } from 'i18n/proxyText';
import { BrainCircuit, ChevronDown, Info } from 'lucide-react';
import { useState } from 'react';
import {
  REVIEW_PLAN_SECTION_SURFACE,
  REVIEW_PLAN_SECTION_TITLE,
} from '../reviewPlanVisualStyles';
import { ReviewFsrsFlowDiagram } from './ReviewFsrsFlowDiagram';

/** 该组件为纯静态说明，无需外部数据。 */
export type ReviewPlanScheduleExplanationProps = Record<string, never>;

const TEXT = createI18nTextProxy('reviewPlan', 'ui.scheduleExplanation', {
  title: 'FSRS 如何安排每张卡',
  summary:
    '单图从本次作答开始，解释四级自评如何形成正式排期、本轮补救如何回到队尾，以及阶段达标后如何进入下一阶段或记忆巩固期。',
  source: 'FSRS 排期 · 本地规则计算',
  boundaryTitle: '重要边界',
  expand: '展开图解',
  collapse: '收起图解',
  boundaryNotes: [
    'D0 表示本次正式复习完成时间；D+1 至 D+8 是标准强度下首次新卡的参考节点，不按计划总天数缩放。',
    '选择重来会在本轮队尾追加一次补救；补救保留练习证据，但不再次修改正式到期时间。',
    'AI 评分不参与到期时间计算，只用于成长曲线、诊断与阶段条件。',
    '额外强化会保留回答、音频、自评与 AI 复盘，但不会改变正式 FSRS 排期。',
    '打开应用、完成正式复习或到达最近排期时间后，系统会自动刷新队列与未来负载。',
    '全部主阶段达标后先进入巩固期；到达计划结束日时由你完成或延长，系统不会静默终止。',
  ],
});

/** 以单张连通 SVG 流程图解释 FSRS 排期、智能排序与四级自评分叉，默认折叠。 */
export const ReviewPlanScheduleExplanation = () => {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      className={REVIEW_PLAN_SECTION_SURFACE}
      data-overview-section="fsrs-explanation"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            className={`flex items-center gap-2 ${REVIEW_PLAN_SECTION_TITLE}`}
          >
            <BrainCircuit
              aria-hidden="true"
              className="h-4 w-4 text-[var(--ui-status-info)]"
            />
            {TEXT.title}
          </h3>
          <p className="mt-1 max-w-2xl text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
            {TEXT.summary}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            aria-expanded={expanded}
            className="flex items-center gap-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)]"
            data-toggle-fsrs-explanation
            onClick={() => setExpanded(current => !current)}
            type="button"
          >
            <ChevronDown
              aria-hidden="true"
              className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
            {expanded ? TEXT.collapse : TEXT.expand}
          </button>
          <span className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
            {TEXT.source}
          </span>
        </div>
      </div>

      {expanded ? (
        <>
          <div className="mt-4 overflow-x-auto rounded-lg bg-[var(--ui-surface-raised)] p-4">
            <div className="min-w-[900px]">
              <ReviewFsrsFlowDiagram />
            </div>
          </div>

          <div
            className="mt-4 rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2.5"
            data-fsrs-boundaries
          >
            <p className="mb-2 flex items-center gap-1.5 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-warning)]">
              <Info aria-hidden="true" className="h-3 w-3 shrink-0" />
              {TEXT.boundaryTitle}
            </p>
            <ul className="grid gap-x-5 gap-y-2 md:grid-cols-2">
              {TEXT.boundaryNotes.map(note => (
                <li
                  className="flex items-start gap-2 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]"
                  key={note}
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ui-status-warning)]"
                  />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </section>
  );
};
