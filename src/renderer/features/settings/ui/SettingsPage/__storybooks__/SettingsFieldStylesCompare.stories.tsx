// Input and select style comparison story for SettingsPage.
import type { Meta, StoryObj } from '@storybook/react-vite';

const LABEL_CLASS =
  'mb-1 block select-text text-[11px] font-medium text-zinc-400';

const sectionClassName =
  'rounded-xl border border-white/8 bg-zinc-900/55 p-4 backdrop-blur-sm';

const baseFieldClassName = [
  'h-8 w-full appearance-none text-sm',
  'transition-colors duration-150',
  'focus:outline-none',
].join(' ');

const SCHEMES = [
  {
    id: 'a',
    name: 'A · 保守优化',
    note: '低风险，去胶囊感',
    inputClassName: [
      baseFieldClassName,
      'rounded-md border border-white/12 bg-zinc-800/80 px-2.5 text-zinc-100',
      'hover:border-white/18',
      'focus:border-blue-400/55 focus:ring-1 focus:ring-blue-400/35',
    ].join(' '),
    selectClassName: [
      baseFieldClassName,
      'rounded-md border border-white/12 bg-zinc-800/80 px-2.5 pr-8 text-zinc-100',
      'hover:border-white/18',
      'focus:border-blue-400/55 focus:ring-1 focus:ring-blue-400/35',
    ].join(' '),
  },
  {
    id: 'b',
    name: 'B · 标准重构',
    note: '一致性最强（推荐）',
    inputClassName: [
      baseFieldClassName,
      'rounded-lg border border-white/10 bg-zinc-900/70 px-2.5 text-zinc-100',
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]',
      'hover:border-white/16 hover:bg-zinc-900/78',
      'focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/28',
    ].join(' '),
    selectClassName: [
      baseFieldClassName,
      'rounded-lg border border-white/10 bg-zinc-900/70 px-2.5 pr-8 text-zinc-100',
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]',
      'hover:border-white/16 hover:bg-zinc-900/78',
      'focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/28',
    ].join(' '),
  },
  {
    id: 'c',
    name: 'C · 精致轻量',
    note: '最轻最利落',
    inputClassName: [
      baseFieldClassName,
      'rounded-md border border-white/9 bg-zinc-900/45 px-2 text-zinc-100',
      'hover:border-white/14 hover:bg-zinc-900/55',
      'focus:border-blue-400/45 focus:ring-1 focus:ring-blue-400/22',
    ].join(' '),
    selectClassName: [
      baseFieldClassName,
      'rounded-md border border-white/9 bg-zinc-900/45 px-2 pr-8 text-zinc-100',
      'hover:border-white/14 hover:bg-zinc-900/55',
      'focus:border-blue-400/45 focus:ring-1 focus:ring-blue-400/22',
    ].join(' '),
  },
] as const;

const FieldStylesCompareDemo = () => {
  return (
    <div className="min-h-screen bg-zinc-950 p-6 text-zinc-100">
      <div className="mx-auto max-w-6xl space-y-4">
        <header>
          <h1 className="select-text text-base font-semibold tracking-tight">
            Settings 输入框/下拉框样式对比
          </h1>
          <p className="mt-1 select-text text-xs text-zinc-400">
            同一布局，不同字段视觉；可直接选择最终方向。
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-3">
          {SCHEMES.map((scheme) => (
            <section className={sectionClassName} key={scheme.id}>
              <div className="mb-3">
                <h2 className="select-text text-sm font-semibold text-zinc-100">
                  {scheme.name}
                </h2>
                <p className="mt-1 select-text text-[11px] text-zinc-400">
                  {scheme.note}
                </p>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className={LABEL_CLASS} htmlFor={`${scheme.id}-silence`}>
                    自动提交静默时长 (ms)
                  </label>
                  <input
                    className={scheme.inputClassName}
                    defaultValue={900}
                    id={`${scheme.id}-silence`}
                    type="number"
                  />
                </div>

                <div>
                  <label className={LABEL_CLASS} htmlFor={`${scheme.id}-chars`}>
                    自动提交最少字符数
                  </label>
                  <input
                    className={scheme.inputClassName}
                    defaultValue={6}
                    id={`${scheme.id}-chars`}
                    type="number"
                  />
                </div>

                <div>
                  <label className={LABEL_CLASS} htmlFor={`${scheme.id}-clean`}>
                    问题清洗
                  </label>
                  <div className="relative">
                    <select
                      className={scheme.selectClassName}
                      defaultValue="basic"
                      id={`${scheme.id}-clean`}
                    >
                      <option value="basic">基础清洗（推荐）</option>
                      <option value="strict">严格清洗</option>
                      <option value="minimal">最小化清洗</option>
                    </select>
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
                      ▾
                    </span>
                  </div>
                </div>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

const meta = {
  title: 'Components/SettingsPage/FieldStylesCompare',
  component: FieldStylesCompareDemo,
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStylesCompareDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Compare: Story = {};
