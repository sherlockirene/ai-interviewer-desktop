// 复盘确认框的独立视觉草案，仅用于 Storybook 方案评审。

import type { Meta, StoryObj } from '@storybook/react-vite';
import { AlertTriangle, Sparkles, Trash2 } from 'lucide-react';

/** 可供评审的确认框视觉方向。 */
type VisualConcept = 'native' | 'minimal' | 'summary';

/** 确认框视觉草案参数。 */
interface ReplayConfirmationVisualConceptProps {
  /** 当前展示的视觉方向。 */
  concept: VisualConcept;
}

/** 草案共用文案。 */
const copy = {
  deleteTitle: '永久删除这张卡片？',
  deleteDetail: '删除后无法恢复，请确认这是你想删除的问题。',
  questionLabel: '问题',
  question: '请解释缓存失效策略，以及服务降级过程中需要考虑哪些边界条件？',
  cancel: '取消',
  deleteAction: '永久删除',
  coverageTitle: '生成整轮复盘',
  coverageDetail: '仍有 4 张卡片缺少单卡复盘，直接生成可能影响准确性。',
  total: '总计',
  ready: '已完成',
  missing: '待补齐',
  direct: '直接生成',
  complete: '补齐后生成',
} as const;

/** 渲染删除和整轮复盘两类确认框的视觉草案。 */
const ReplayConfirmationVisualConcept = ({
  concept,
}: ReplayConfirmationVisualConceptProps) => {
  if (concept === 'minimal') {
    return (
      <div className="flex flex-col items-center gap-8">
        <section className="w-[460px] rounded-lg border border-zinc-800 bg-zinc-900 px-6 py-5 shadow-xl shadow-black/25">
          <h2 className="text-base font-semibold text-zinc-100">
            {copy.deleteTitle}
          </h2>
          <p className="mt-2 text-xs leading-5 text-zinc-500">
            {copy.deleteDetail}
          </p>
          <p className="mt-5 border-l-2 border-red-400/60 pl-3 text-sm leading-6 text-zinc-300">
            {copy.question}
          </p>
          <footer className="mt-6 flex justify-end gap-2">
            <button className="rounded-md px-3 py-2 text-xs text-zinc-400 hover:bg-zinc-800">
              {copy.cancel}
            </button>
            <button className="rounded-md bg-red-500/90 px-3 py-2 text-xs font-medium text-white">
              {copy.deleteAction}
            </button>
          </footer>
        </section>

        <section className="w-[460px] rounded-lg border border-zinc-800 bg-zinc-900 px-6 py-5 shadow-xl shadow-black/25">
          <h2 className="text-base font-semibold text-zinc-100">
            {copy.coverageTitle}
          </h2>
          <p className="mt-3 text-sm leading-6 text-zinc-400">
            {copy.coverageDetail}
          </p>
          <footer className="mt-6 flex justify-end gap-2">
            <button className="rounded-md px-3 py-2 text-xs text-zinc-400 hover:bg-zinc-800">
              {copy.cancel}
            </button>
            <button className="rounded-md border border-zinc-700 px-3 py-2 text-xs text-zinc-300">
              {copy.direct}
            </button>
            <button className="rounded-md bg-sky-500 px-3 py-2 text-xs font-medium text-zinc-950">
              {copy.complete}
            </button>
          </footer>
        </section>
      </div>
    );
  }

  if (concept === 'summary') {
    return (
      <div className="flex flex-col items-center gap-8">
        <section className="w-[520px] overflow-hidden rounded-xl border border-zinc-700/70 bg-zinc-900 shadow-xl shadow-black/25">
          <header className="flex items-center gap-3 border-b border-zinc-800 px-6 py-4">
            <span className="flex size-8 items-center justify-center rounded-md bg-red-500/10 text-red-300">
              <Trash2 size={15} />
            </span>
            <h2 className="text-sm font-semibold text-zinc-100">
              {copy.deleteTitle}
            </h2>
          </header>
          <div className="px-6 py-5">
            <p className="text-xs text-zinc-500">{copy.questionLabel}</p>
            <p className="mt-2 rounded-lg bg-zinc-950/55 px-4 py-3 text-sm leading-6 text-zinc-300 ring-1 ring-zinc-800">
              {copy.question}
            </p>
            <p className="mt-3 text-xs text-zinc-500">{copy.deleteDetail}</p>
          </div>
          <footer className="flex justify-end gap-2 border-t border-zinc-800 bg-zinc-950/20 px-6 py-3">
            <button className="rounded-md px-3 py-2 text-xs text-zinc-400">
              {copy.cancel}
            </button>
            <button className="rounded-md bg-red-500/20 px-3 py-2 text-xs font-medium text-red-200 ring-1 ring-red-400/25">
              {copy.deleteAction}
            </button>
          </footer>
        </section>

        <section className="w-[520px] overflow-hidden rounded-xl border border-zinc-700/70 bg-zinc-900 shadow-xl shadow-black/25">
          <header className="flex items-center gap-3 border-b border-zinc-800 px-6 py-4">
            <span className="flex size-8 items-center justify-center rounded-md bg-sky-500/10 text-sky-300">
              <Sparkles size={15} />
            </span>
            <h2 className="text-sm font-semibold text-zinc-100">
              {copy.coverageTitle}
            </h2>
          </header>
          <div className="px-6 py-5">
            <div className="grid grid-cols-3 gap-2">
              {[
                [copy.total, '12'],
                [copy.ready, '8'],
                [copy.missing, '4'],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg bg-zinc-950/45 px-3 py-3 ring-1 ring-zinc-800"
                >
                  <p className="text-[10px] text-zinc-500">{label}</p>
                  <p className="mt-1 text-lg font-semibold text-zinc-200">
                    {value}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-5 text-zinc-500">
              {copy.coverageDetail}
            </p>
          </div>
          <footer className="flex justify-end gap-2 border-t border-zinc-800 bg-zinc-950/20 px-6 py-3">
            <button className="rounded-md px-3 py-2 text-xs text-zinc-400">
              {copy.cancel}
            </button>
            <button className="rounded-md border border-zinc-700 px-3 py-2 text-xs text-zinc-300">
              {copy.direct}
            </button>
            <button className="rounded-md bg-sky-500/20 px-3 py-2 text-xs font-medium text-sky-200 ring-1 ring-sky-400/25">
              {copy.complete}
            </button>
          </footer>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-8">
      <section className="w-[480px] rounded-xl border border-zinc-700/70 bg-zinc-900 px-6 py-5 shadow-xl shadow-black/25">
        <header className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-300">
            <AlertTriangle size={15} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              {copy.deleteTitle}
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {copy.deleteDetail}
            </p>
          </div>
        </header>
        <div className="mt-5 rounded-lg bg-zinc-950/45 px-4 py-3 ring-1 ring-zinc-800">
          <p className="text-[10px] font-medium text-zinc-600">
            {copy.questionLabel}
          </p>
          <p className="mt-1.5 text-sm leading-6 text-zinc-300">
            {copy.question}
          </p>
        </div>
        <footer className="mt-5 flex justify-end gap-2">
          <button className="rounded-md px-3 py-2 text-xs text-zinc-400 hover:bg-zinc-800">
            {copy.cancel}
          </button>
          <button className="rounded-md bg-red-500/20 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-500/30">
            {copy.deleteAction}
          </button>
        </footer>
      </section>

      <section className="w-[480px] rounded-xl border border-zinc-700/70 bg-zinc-900 px-6 py-5 shadow-xl shadow-black/25">
        <header className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-sky-300">
            <Sparkles size={15} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              {copy.coverageTitle}
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {copy.coverageDetail}
            </p>
          </div>
        </header>
        <div className="mt-5 flex items-center gap-5 rounded-lg bg-zinc-950/35 px-4 py-3 ring-1 ring-zinc-800">
          {[
            [copy.total, '12'],
            [copy.ready, '8'],
            [copy.missing, '4'],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 flex-1">
              <p className="text-[10px] text-zinc-600">{label}</p>
              <p className="mt-1 text-sm font-semibold text-zinc-300">
                {value}
              </p>
            </div>
          ))}
        </div>
        <footer className="mt-5 flex justify-end gap-2">
          <button className="rounded-md px-3 py-2 text-xs text-zinc-400 hover:bg-zinc-800">
            {copy.cancel}
          </button>
          <button className="rounded-md border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800">
            {copy.direct}
          </button>
          <button className="rounded-md bg-sky-500 px-3 py-2 text-xs font-medium text-zinc-950 hover:bg-sky-400">
            {copy.complete}
          </button>
        </footer>
      </section>
    </div>
  );
};

const meta = {
  title: 'Renderer/Concepts/ReplayConfirmation',
  component: ReplayConfirmationVisualConcept,
  parameters: { layout: 'fullscreen' },
  decorators: [
    Story => (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-10">
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof ReplayConfirmationVisualConcept>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 方案 A：接近 macOS 工具弹框的原生层级。 */
export const NativeUtility: Story = {
  args: { concept: 'native' },
};

/** 方案 B：减少装饰元素的极简排版。 */
export const MinimalText: Story = {
  args: { concept: 'minimal' },
};

/** 方案 C：强化统计信息和固定操作栏。 */
export const SummaryPanel: Story = {
  args: { concept: 'summary' },
};
