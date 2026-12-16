import type { Meta, StoryObj } from '@storybook/react-vite';
import { Timeline } from '../Timeline';
import { useState } from 'react';

const meta: Meta<typeof Timeline> = {
  title: 'Primitives/Timeline',
  component: Timeline,
  parameters: {
    docs: {
      description: {
        component: 'Timeline component with multiple UX design variations',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

const experiences = [
  {
    role: 'Senior Frontend Engineer',
    company: 'Vercel · San Francisco',
    period: '2022 - Present',
    description: 'Leading design system team, optimizing performance for millions of users. Architected component library used across 50+ teams.',
  },
  {
    role: 'Full Stack Developer',
    company: 'Stripe · Remote',
    period: '2020 - 2022',
    description: 'Built payment infrastructure, improved dashboard UX, reduced load times by 40%.',
  },
  {
    role: 'Software Engineer',
    company: 'Airbnb · San Francisco',
    period: '2018 - 2020',
    description: 'Developed search and booking features, contributed to design system.',
  },
];

// ═══════════════════════════════════════════════════════════
// 方案 A: 极简细线 - 多种节点样式
// ═══════════════════════════════════════════════════════════

const MinimalTimelineV1 = () => (
  <div className="p-10 max-w-2xl">
    <h2 className="text-xl font-light text-zinc-300 mb-8 pb-4 border-b border-zinc-800">
      Experience <span className="text-sm text-zinc-500 ml-2">方案 A1: 空心细环</span>
    </h2>
    <div className="relative">
      {experiences.map((exp, index) => (
        <div key={exp.role} className="flex gap-4 items-start">
          <div className="relative flex flex-col items-center w-4 shrink-0 pt-2">
            {index < experiences.length - 1 && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-px h-[calc(100%+24px)] bg-zinc-800/40" />
            )}
            <div className="w-2 h-2 rounded-full border border-zinc-600 bg-transparent" />
          </div>
          <div className="flex-1 pb-8">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h3 className="text-base font-medium text-zinc-200">{exp.role}</h3>
              <span className="text-sm text-zinc-600">{exp.period}</span>
            </div>
            <div className="mt-1 text-sm text-zinc-500">{exp.company}</div>
            <p className="mt-2 text-sm text-zinc-500/70 leading-relaxed">{exp.description}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const MinimalTimelineV2 = () => (
  <div className="p-10 max-w-2xl">
    <h2 className="text-xl font-light text-zinc-300 mb-8 pb-4 border-b border-zinc-800">
      Experience <span className="text-sm text-zinc-500 ml-2">方案 A2: 实心小点</span>
    </h2>
    <div className="relative">
      {experiences.map((exp, index) => (
        <div key={exp.role} className="flex gap-4 items-start">
          <div className="relative flex flex-col items-center w-4 shrink-0 pt-2.5">
            {index < experiences.length - 1 && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-px h-[calc(100%+24px)] bg-zinc-800/30" />
            )}
            <div className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
          </div>
          <div className="flex-1 pb-8">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h3 className="text-base font-medium text-zinc-200">{exp.role}</h3>
              <span className="text-sm text-zinc-600">{exp.period}</span>
            </div>
            <div className="mt-1 text-sm text-zinc-500">{exp.company}</div>
            <p className="mt-2 text-sm text-zinc-500/70 leading-relaxed">{exp.description}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const MinimalTimelineV3 = () => (
  <div className="p-10 max-w-2xl">
    <h2 className="text-xl font-light text-zinc-300 mb-8 pb-4 border-b border-zinc-800">
      Experience <span className="text-sm text-zinc-500 ml-2">方案 A3: 无节点纯线</span>
    </h2>
    <div className="relative">
      {experiences.map((exp, index) => (
        <div key={exp.role} className="flex gap-4 items-start">
          <div className="relative flex flex-col items-center w-4 shrink-0">
            {index < experiences.length - 1 && (
              <div className="absolute top-2 left-1/2 -translate-x-1/2 w-px h-[calc(100%+32px)] bg-zinc-800/30" />
            )}
            <div className="w-2 h-2" />
          </div>
          <div className="flex-1 pb-8">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h3 className="text-base font-medium text-zinc-200">{exp.role}</h3>
              <span className="text-sm text-zinc-600">{exp.period}</span>
            </div>
            <div className="mt-1 text-sm text-zinc-500">{exp.company}</div>
            <p className="mt-2 text-sm text-zinc-500/70 leading-relaxed">{exp.description}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const MinimalTimelineV4 = () => (
  <div className="p-10 max-w-2xl">
    <h2 className="text-xl font-light text-zinc-300 mb-8 pb-4 border-b border-zinc-800">
      Experience <span className="text-sm text-zinc-500 ml-2">方案 A4: 短横线标记</span>
    </h2>
    <div className="relative">
      {experiences.map((exp, index) => (
        <div key={exp.role} className="flex gap-4 items-start">
          <div className="relative flex flex-col items-center w-6 shrink-0 pt-2.5">
            {index < experiences.length - 1 && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-px h-[calc(100%+24px)] bg-zinc-800/40" />
            )}
            <div className="w-3 h-px bg-zinc-600 rounded-full" />
          </div>
          <div className="flex-1 pb-8">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h3 className="text-base font-medium text-zinc-200">{exp.role}</h3>
              <span className="text-sm text-zinc-600">{exp.period}</span>
            </div>
            <div className="mt-1 text-sm text-zinc-500">{exp.company}</div>
            <p className="mt-2 text-sm text-zinc-500/70 leading-relaxed">{exp.description}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const MinimalTimelineV5 = () => (
  <div className="p-10 max-w-2xl">
    <h2 className="text-xl font-light text-zinc-300 mb-8 pb-4 border-b border-zinc-800">
      Experience <span className="text-sm text-zinc-500 ml-2">方案 A5: 虚线连接</span>
    </h2>
    <div className="relative">
      {experiences.map((exp, index) => (
        <div key={exp.role} className="flex gap-4 items-start">
          <div className="relative flex flex-col items-center w-4 shrink-0 pt-2">
            {index < experiences.length - 1 && (
              <div
                className="absolute top-3 left-1/2 -translate-x-1/2 w-px h-[calc(100%+24px)] border-l border-dashed border-zinc-800/50"
              />
            )}
            <div className="w-2 h-2 rounded-full border border-zinc-600 bg-zinc-900" />
          </div>
          <div className="flex-1 pb-8">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h3 className="text-base font-medium text-zinc-200">{exp.role}</h3>
              <span className="text-sm text-zinc-600">{exp.period}</span>
            </div>
            <div className="mt-1 text-sm text-zinc-500">{exp.company}</div>
            <p className="mt-2 text-sm text-zinc-500/70 leading-relaxed">{exp.description}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════
// 方案 B: 左侧时间戳
// ═══════════════════════════════════════════════════════════

const TimestampTimeline = () => (
  <div className="p-10 max-w-2xl">
    <h2 className="text-xl font-light text-zinc-300 mb-8 pb-4 border-b border-zinc-800">
      Experience <span className="text-sm text-zinc-500 ml-2">方案 B: 左侧时间戳</span>
    </h2>
    <div className="space-y-6">
      {experiences.map((exp, index) => (
        <div key={exp.period} className="flex gap-6">
          <div className="w-24 shrink-0 text-right">
            <div className="text-xs text-zinc-600">{exp.period.split(' - ')[0]}</div>
            <div className="text-xs text-zinc-500">{exp.period.split(' - ')[1]}</div>
          </div>
          <div className="flex-1 border-l border-zinc-800/20 pl-6">
            <h3 className="text-base font-medium text-zinc-200">{exp.role}</h3>
            <div className="mt-1 text-sm text-zinc-500">{exp.company}</div>
            <p className="mt-2 text-sm text-zinc-500/70 leading-relaxed">{exp.description}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════
// 方案 C: 卡片式
// ═══════════════════════════════════════════════════════════

const CardTimeline = () => (
  <div className="p-10 max-w-2xl">
    <h2 className="text-xl font-light text-zinc-300 mb-8 pb-4 border-b border-zinc-800">
      Experience <span className="text-sm text-zinc-500 ml-2">方案 C: 卡片式</span>
    </h2>
    <div className="space-y-3">
      {experiences.map((exp, index) => (
        <div
          key={exp.period}
          className="relative bg-zinc-900/30 border border-zinc-800/30 rounded-lg p-4 overflow-hidden"
        >
          <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-emerald-600/50" />
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-base font-medium text-zinc-200">{exp.role}</h3>
            <span className="text-sm text-zinc-600">{exp.period}</span>
          </div>
          <div className="mt-1 text-sm text-zinc-500">{exp.company}</div>
          <p className="mt-2 text-sm text-zinc-500/70 leading-relaxed">{exp.description}</p>
        </div>
      ))}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════
// Interactive Selector
// ═══════════════════════════════════════════════════════════

type DesignVariant = 'a1' | 'a2' | 'a3' | 'a4' | 'a5' | 'b' | 'c';

const DesignSelector = ({
  value,
  onChange,
}: {
  value: DesignVariant;
  onChange: (v: DesignVariant) => void;
}) => {
  const options: { key: DesignVariant; label: string; desc: string }[] = [
    { key: 'a1', label: 'A1', desc: '空心细环' },
    { key: 'a2', label: 'A2', desc: '实心小点' },
    { key: 'a3', label: 'A3', desc: '无节点纯线' },
    { key: 'a4', label: 'A4', desc: '短横线标记' },
    { key: 'a5', label: 'A5', desc: '虚线连接' },
    { key: 'b', label: 'B', desc: '左侧时间戳' },
    { key: 'c', label: 'C', desc: '卡片式' },
  ];

  return (
    <div className="mb-6 p-4 bg-zinc-900/50 rounded-lg border border-zinc-800">
      <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-3 block">
        UX 设计方案
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <button
            key={opt.key}
            onClick={() => onChange(opt.key)}
            className={`px-3 py-2 rounded-md text-sm transition-colors ${
              value === opt.key
                ? 'bg-zinc-700 text-zinc-200 border border-zinc-600'
                : 'bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            <span className="font-medium">{opt.label}</span>
            <span className="ml-1.5 text-xs opacity-70">{opt.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

const InteractiveTimeline = () => {
  const [variant, setVariant] = useState<DesignVariant>('a1');

  switch (variant) {
    case 'a1': return <MinimalTimelineV1 />;
    case 'a2': return <MinimalTimelineV2 />;
    case 'a3': return <MinimalTimelineV3 />;
    case 'a4': return <MinimalTimelineV4 />;
    case 'a5': return <MinimalTimelineV5 />;
    case 'b': return <TimestampTimeline />;
    case 'c': return <CardTimeline />;
    default: return <MinimalTimelineV1 />;
  }
};

// ═══════════════════════════════════════════════════════════
// Stories
// ═══════════════════════════════════════════════════════════

export const Default: Story = {
  args: {
    items: [],
    format: { title: 'name' },
  },
  render: () => (
    <div className="space-y-16">
      <MinimalTimelineV1 />
      <MinimalTimelineV2 />
      <MinimalTimelineV3 />
      <MinimalTimelineV4 />
      <MinimalTimelineV5 />
      <TimestampTimeline />
      <CardTimeline />
    </div>
  ),
};

export const _Interactive: Story = {
  name: '🎨 Interactive Design Explorer',
  render: () => {
    const [variant, setVariant] = useState<DesignVariant>('a1');
    return (
      <div className="p-6">
        <DesignSelector value={variant} onChange={setVariant} />
        {variant === 'a1' && <MinimalTimelineV1 />}
        {variant === 'a2' && <MinimalTimelineV2 />}
        {variant === 'a3' && <MinimalTimelineV3 />}
        {variant === 'a4' && <MinimalTimelineV4 />}
        {variant === 'a5' && <MinimalTimelineV5 />}
        {variant === 'b' && <TimestampTimeline />}
        {variant === 'c' && <CardTimeline />}
      </div>
    );
  },
};

export const _MinimalV1: Story = { name: '方案 A1: 空心细环', render: () => <MinimalTimelineV1 /> };
export const _MinimalV2: Story = { name: '方案 A2: 实心小点', render: () => <MinimalTimelineV2 /> };
export const _MinimalV3: Story = { name: '方案 A3: 无节点纯线', render: () => <MinimalTimelineV3 /> };
export const _MinimalV4: Story = { name: '方案 A4: 短横线标记', render: () => <MinimalTimelineV4 /> };
export const _MinimalV5: Story = { name: '方案 A5: 虚线连接', render: () => <MinimalTimelineV5 /> };
export const _Timestamp: Story = { name: '方案 B: 左侧时间戳', render: () => <TimestampTimeline /> };
export const _Card: Story = { name: '方案 C: 卡片式', render: () => <CardTimeline /> };
