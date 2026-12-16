import type { Meta, StoryObj } from '@storybook/react';
import { DockTimeline, type DockTimelineProps } from '../DockTimeline';

const meta: Meta<typeof DockTimeline> = {
  title: 'Features/Interview/DockTimeline',
  component: DockTimeline,
  argTypes: {
    onSelectCardIndex: { action: 'selectCardIndex' },
    dockAlignment: {
      control: 'select',
      options: ['center', 'start'],
    },
    nodeVariant: {
      control: 'select',
      options: ['dot', 'bar'],
    },
    orientation: {
      control: 'select',
      options: ['horizontal', 'vertical'],
    },
    edgeFade: {
      control: 'boolean',
    },
  },
};

export default meta;
type Story = StoryObj<DockTimelineProps>;

export const Default: Story = {
  args: {
    cardsStatus: 'ready',
    activeCardIndex: 3,
    cardCount: 7,
    totalCount: 7,
    isSingleCard: false,
    timelineItems: [
      { cardId: '1', status: 'done' as const, absoluteIndex: 1 },
      { cardId: '2', status: 'done' as const, absoluteIndex: 2 },
      { cardId: '3', status: 'partial' as const, absoluteIndex: 3 },
      { cardId: '4', status: 'generating' as const, absoluteIndex: 4 },
      { cardId: '5', status: 'idle' as const, absoluteIndex: 5 },
      { cardId: '6', status: 'idle' as const, absoluteIndex: 6 },
      { cardId: '7', status: 'error' as const, absoluteIndex: 7 },
    ],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
    dockAlignment: 'center',
    nodeVariant: 'dot',
    orientation: 'horizontal',
    edgeFade: true,
  },
};

export const DotHorizontal: Story = {
  args: {
    ...Default.args,
    nodeVariant: 'dot',
    orientation: 'horizontal',
  },
};

export const BarHorizontal: Story = {
  args: {
    ...Default.args,
    nodeVariant: 'bar',
    orientation: 'horizontal',
  },
};

export const CurrentCardGenerating: Story = {
  args: {
    cardsStatus: 'ready',
    activeCardIndex: 2,
    cardCount: 5,
    totalCount: 5,
    isSingleCard: false,
    timelineItems: [
      { cardId: '1', status: 'done' as const, absoluteIndex: 1 },
      { cardId: '2', status: 'done' as const, absoluteIndex: 2 },
      { cardId: '3', status: 'generating' as const, absoluteIndex: 3 },
      { cardId: '4', status: 'idle' as const, absoluteIndex: 4 },
      { cardId: '5', status: 'idle' as const, absoluteIndex: 5 },
    ],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};

export const SingleCard: Story = {
  args: {
    cardsStatus: 'ready',
    activeCardIndex: 0,
    cardCount: 1,
    totalCount: 1,
    isSingleCard: true,
    timelineItems: [{ cardId: '1', status: 'done' as const, absoluteIndex: 1 }],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};

export const ShortListEmptyTrack: Story = {
  args: {
    cardsStatus: 'ready',
    activeCardIndex: 1,
    cardCount: 3,
    totalCount: 3,
    isSingleCard: false,
    timelineItems: [
      {
        cardId: 'short-1',
        status: 'done' as const,
        absoluteIndex: 1,
        questionPreview: '介绍一个你修复过的复杂问题',
      },
      {
        cardId: 'short-2',
        status: 'generating' as const,
        absoluteIndex: 2,
        questionPreview: '如何设计可扩展的前端状态层',
      },
      {
        cardId: 'short-3',
        status: 'error' as const,
        absoluteIndex: 3,
        questionPreview: '解释一次线上事故排查过程',
      },
    ],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};

export const ShortListStartAligned: Story = {
  args: {
    ...ShortListEmptyTrack.args,
    dockAlignment: 'start',
  },
};

export const EdgeHover: Story = {
  args: {
    cardsStatus: 'ready',
    activeCardIndex: 0,
    cardCount: 5,
    totalCount: 5,
    isSingleCard: false,
    timelineItems: [
      { cardId: 'edge-1', status: 'generating' as const, absoluteIndex: 1 },
      { cardId: 'edge-2', status: 'done' as const, absoluteIndex: 2 },
      { cardId: 'edge-3', status: 'done' as const, absoluteIndex: 3 },
      { cardId: 'edge-4', status: 'partial' as const, absoluteIndex: 4 },
      { cardId: 'edge-5', status: 'idle' as const, absoluteIndex: 5 },
    ],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};

export const ManyCards: Story = {
  args: {
    cardsStatus: 'ready',
    activeCardIndex: 12,
    cardCount: 25,
    totalCount: 25,
    isSingleCard: false,
    timelineItems: Array.from({ length: 25 }, (_, i) => ({
      cardId: String(i + 1),
      absoluteIndex: i + 1,
      status:
        i < 8
          ? ('done' as const)
          : i === 12
            ? ('generating' as const)
            : ('idle' as const),
      questionPreview: `Question ${i + 1}`,
    })),
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
    edgeFade: true,
  },
};

export const HorizontalOverflowFade: Story = {
  args: {
    ...ManyCards.args,
    nodeVariant: 'dot',
    orientation: 'horizontal',
    edgeFade: true,
  },
  decorators: [
    StoryComponent => (
      <div className="max-w-[360px] bg-zinc-950 p-4">
        <StoryComponent />
      </div>
    ),
  ],
};

export const VerticalDot: Story = {
  args: {
    ...Default.args,
    nodeVariant: 'dot',
    orientation: 'vertical',
  },
  decorators: [
    StoryComponent => (
      <div className="flex h-80 items-center justify-center bg-zinc-950 p-6">
        <StoryComponent />
      </div>
    ),
  ],
};

export const VerticalBar: Story = {
  args: {
    ...Default.args,
    nodeVariant: 'bar',
    orientation: 'vertical',
  },
  decorators: VerticalDot.decorators,
};

export const VerticalOverflowFade: Story = {
  args: {
    ...ManyCards.args,
    nodeVariant: 'bar',
    orientation: 'vertical',
    edgeFade: true,
  },
  decorators: VerticalDot.decorators,
};

const currentMarkerPreviewArgs: DockTimelineProps = {
  cardsStatus: 'ready',
  activeCardIndex: 4,
  cardCount: 9,
  totalCount: 9,
  isSingleCard: false,
  timelineItems: [
    { cardId: 'current-option-1', status: 'done', absoluteIndex: 1 },
    { cardId: 'current-option-2', status: 'done', absoluteIndex: 2 },
    { cardId: 'current-option-3', status: 'partial', absoluteIndex: 3 },
    { cardId: 'current-option-4', status: 'generating', absoluteIndex: 4 },
    { cardId: 'current-option-5', status: 'done', absoluteIndex: 5 },
    { cardId: 'current-option-6', status: 'idle', absoluteIndex: 6 },
    { cardId: 'current-option-7', status: 'idle', absoluteIndex: 7 },
    { cardId: 'current-option-8', status: 'error', absoluteIndex: 8 },
    { cardId: 'current-option-9', status: 'idle', absoluteIndex: 9 },
  ],
  onSelectCardIndex: () => {},
  timelineLabel: 'Card timeline',
  timelinePositionLabel: '{current} / {total}',
  dockAlignment: 'center',
};

const currentMarkerOptions = [
  {
    className: 'current-marker-ring',
    title: '方案 A：外描边',
    note: '不改变尺寸，状态色仍然清晰，hover 放大时跟随节点。',
  },
  {
    className: 'current-marker-underline',
    title: '方案 B：短下划线',
    note: '和节点本体解耦，最不干扰状态色和光晕。',
  },
  {
    className: 'current-marker-ring-underline',
    title: '方案 C：外描边 + 短下划线',
    note: '识别最强，但视觉元素略多。',
  },
  {
    className: 'current-marker-anchor',
    title: '方案 D：顶部定位点',
    note: '占用空间小，但和生成中呼吸态同时出现时辨识度一般。',
  },
] as const;

export const CurrentMarkerOptions: Story = {
  render: () => (
    <div className="space-y-5 bg-zinc-950 p-5">
      <style>
        {`
          .current-marker-option [data-testid="dock-timeline-marker-4"] {
            position: relative;
          }

          .current-marker-ring [data-testid="dock-timeline-marker-4"] > span,
          .current-marker-ring-underline [data-testid="dock-timeline-marker-4"] > span {
            box-shadow:
              0 0 0 2px rgb(244 244 245 / 0.92),
              0 0 0 5px rgb(34 211 238 / 0.18),
              var(--current-marker-existing-glow, 0 0 0 0 transparent);
          }

          .current-marker-underline [data-testid="dock-timeline-marker-4"]::after,
          .current-marker-ring-underline [data-testid="dock-timeline-marker-4"]::after {
            content: '';
            position: absolute;
            left: 50%;
            bottom: -4px;
            width: 12px;
            height: 2px;
            border-radius: 999px;
            background: rgb(244 244 245 / 0.95);
            box-shadow: 0 0 6px rgb(34 211 238 / 0.45);
            transform: translateX(-50%);
          }

          .current-marker-anchor [data-testid="dock-timeline-marker-4"]::before {
            content: '';
            position: absolute;
            left: 50%;
            top: 0;
            width: 4px;
            height: 4px;
            border-radius: 999px;
            background: rgb(244 244 245 / 0.95);
            box-shadow: 0 0 6px rgb(34 211 238 / 0.5);
            transform: translate(-50%, -7px);
          }
        `}
      </style>
      {currentMarkerOptions.map(option => (
        <section
          key={option.className}
          className={`current-marker-option ${option.className} rounded border border-zinc-800 bg-zinc-900/70 px-4 py-3`}
        >
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <h3 className="text-sm font-medium text-zinc-100">
              {option.title}
            </h3>
            <p className="text-xs text-zinc-400">{option.note}</p>
          </div>
          <DockTimeline {...currentMarkerPreviewArgs} />
        </section>
      ))}
    </div>
  ),
};
