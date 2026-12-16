// Storybook stories for TeleprompterPanel component
import type { Meta, StoryObj } from '@storybook/react-vite';

import { TeleprompterPanel } from '../TeleprompterPanel';

const meta = {
  title: 'Renderer/Components/Teleprompter/TeleprompterPanel',
  component: TeleprompterPanel,
  tags: ['autodocs'],
  args: {
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
  },
  parameters: {
    layout: 'centered',
    backgrounds: {
      default: 'dark',
      values: [
        { name: 'dark', value: '#18181b' },
        { name: 'light', value: '#ffffff' },
      ],
    },
  },
} satisfies Meta<typeof TeleprompterPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

const mockAnswer = {
  summary: 'Use **caching** and _batching_ to minimize latency.',
  keyPoints: [
    'Add a `CDN` layer for static assets.',
    'Use **request coalescing** to reduce duplicate hits.',
    'Monitor p95 latency before rollout.',
  ],
  explanation:
    'Caching reduces repeated work. Start with a small TTL and increase based on hit rates.',
  reasoning:
    'Performance optimization requires measuring before and after. Identify the bottleneck first.',
};

const longAnswer = {
  summary: 'Prioritize **measurable outcomes** before implementation details.',
  keyPoints: [
    'Define clear success metrics upfront.',
    'Use A/B testing for validation.',
    'Rollback strategy is essential.',
    'Monitor error rates continuously.',
    'Document lessons learned.',
  ],
  explanation: `When optimizing performance, follow this approach:

1. **Measure first** - Identify actual bottlenecks
2. **Hypothesize** - Form a theory about the solution
3. **Implement** - Make targeted changes
4. **Validate** - Measure again to confirm improvement

\`\`\`tsx
// Example: Memoization
const Row = React.memo(function Row({ item }) {
  return <div>{item.name}</div>;
});
\`\`\`

Remember: premature optimization is the root of all evil.`,
  reasoning:
    'This approach ensures we solve real problems, not imagined ones. Data-driven decisions reduce waste.',
};

// 更长内容：保证在受限高度容器内溢出，自动滚动效果可见。
const scrollAnswer = {
  ...longAnswer,
  explanation: `${longAnswer.explanation}

## Deep Dive

Caching strategy has multiple layers to consider:

1. **Browser cache** - Leverage HTTP cache headers for static assets
2. **CDN cache** - Edge caching reduces origin load dramatically
3. **Application cache** - In-memory stores like Redis for hot data
4. **Database cache** - Query result caching with careful invalidation

Each layer has different TTL characteristics and invalidation
strategies. Start from the edge and work inward.

## Common Pitfalls

- Cache stampede when many requests miss simultaneously
- Stale data served after writes without proper invalidation
- Memory pressure from unbounded cache growth
- Inconsistent behavior between cached and uncached paths

## Verification Checklist

Measure hit rates, p95 latency, and origin load before and after
each change. Roll out gradually with feature flags so regressions
can be reverted quickly without redeploying.`,
};

// Standard view - basic teleprompter panel
export const StandardView: Story = {
  name: 'Standard View',
  args: {
    answer: mockAnswer,
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
  },
  parameters: {
    docs: {
      description: {
        story: 'Standard teleprompter view with typical answer content.',
      },
    },
  },
};

// Teleprompter view mode (shown in side panel)
export const TeleprompterSidePanel: Story = {
  name: 'Teleprompter View (Side Panel)',
  args: {
    answer: longAnswer,
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story: 'Teleprompter panel shown in side-by-side layout mode.',
      },
    },
  },
};

// Focus mode - overlay appearance
// 固定视口高度 + autoScroll，还原聚焦模式"窄列逐行滚动"的真实观感；
// 右上角 close 按钮即退出聚焦入口。
export const FocusMode: Story = {
  name: 'Focus Mode',
  args: {
    answer: scrollAnswer,
    width: 400,
    fontSize: 'lg',
    lineHeight: 'relaxed',
    autoScroll: true,
    scrollSpeed: 5,
    showCloseButton: true,
    onClose: () => {},
  },
  decorators: [
    Story => (
      <div className="relative h-screen bg-zinc-950">
        <Story />
      </div>
    ),
  ],
  parameters: {
    layout: 'fullscreen',
    backgrounds: {
      default: 'dark',
    },
    docs: {
      description: {
        story: 'Focus mode with auto-scroll and close button (exit entry).',
      },
    },
  },
};

// Auto scrolling state
// 400px 受限高度让内容溢出，autoScroll 开启后 1 秒起滚。
export const AutoScrolling: Story = {
  name: 'Auto Scrolling',
  args: {
    answer: scrollAnswer,
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
    autoScroll: true,
    scrollSpeed: 5,
  },
  decorators: [
    Story => (
      <div className="h-[400px] overflow-hidden rounded-lg border border-zinc-800">
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: {
      description: {
        story:
          'Panel with auto-scroll enabled. Content scrolls automatically at configured speed.',
      },
    },
  },
};

// Different width settings
export const Width200px: Story = {
  name: 'Width: 200px (Narrow)',
  args: {
    answer: mockAnswer,
    width: 200,
    fontSize: 'sm',
    lineHeight: 'compact',
  },
  parameters: {
    docs: {
      description: {
        story: 'Narrow teleprompter panel (200px width).',
      },
    },
  },
};

export const Width280px: Story = {
  name: 'Width: 280px (Default)',
  args: {
    answer: mockAnswer,
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
  },
  parameters: {
    docs: {
      description: {
        story: 'Default teleprompter panel width (280px).',
      },
    },
  },
};

export const Width400px: Story = {
  name: 'Width: 400px (Wide)',
  args: {
    answer: mockAnswer,
    width: 400,
    fontSize: 'lg',
    lineHeight: 'relaxed',
  },
  parameters: {
    docs: {
      description: {
        story: 'Wide teleprompter panel (400px width).',
      },
    },
  },
};

// Different font sizes
export const FontSizeSmall: Story = {
  name: 'Font Size: Small',
  args: {
    answer: mockAnswer,
    width: 280,
    fontSize: 'sm',
    lineHeight: 'comfortable',
  },
  parameters: {
    docs: {
      description: {
        story: 'Small font size for compact viewing.',
      },
    },
  },
};

export const FontSizeBase: Story = {
  name: 'Font Size: Base',
  args: {
    answer: mockAnswer,
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
  },
  parameters: {
    docs: {
      description: {
        story: 'Base (default) font size.',
      },
    },
  },
};

export const FontSizeLarge: Story = {
  name: 'Font Size: Large',
  args: {
    answer: mockAnswer,
    width: 280,
    fontSize: 'lg',
    lineHeight: 'relaxed',
  },
  parameters: {
    docs: {
      description: {
        story: 'Large font size for better readability.',
      },
    },
  },
};

// Empty state
export const EmptyState: Story = {
  name: 'Empty State',
  args: {
    answer: undefined,
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
  },
  parameters: {
    docs: {
      description: {
        story: 'Empty state when no answer is available.',
      },
    },
  },
};

// With reasoning only
export const ReasoningOnly: Story = {
  name: 'With Reasoning',
  args: {
    answer: {
      summary: '',
      keyPoints: [],
      explanation: '',
      reasoning:
        'This is a complex problem. Let me break it down:\n\n1. First, identify constraints\n2. Then evaluate trade-offs\n3. Finally, recommend solution',
    },
    width: 280,
    fontSize: 'base',
    lineHeight: 'comfortable',
  },
  parameters: {
    docs: {
      description: {
        story: 'Panel showing only reasoning content.',
      },
    },
  },
};

// Compact line height
export const LineHeightCompact: Story = {
  name: 'Line Height: Compact',
  args: {
    answer: longAnswer,
    width: 280,
    fontSize: 'base',
    lineHeight: 'compact',
  },
  parameters: {
    docs: {
      description: {
        story: 'Compact line height for dense content.',
      },
    },
  },
};

// Relaxed line height
export const LineHeightRelaxed: Story = {
  name: 'Line Height: Relaxed',
  args: {
    answer: longAnswer,
    width: 280,
    fontSize: 'base',
    lineHeight: 'relaxed',
  },
  parameters: {
    docs: {
      description: {
        story: 'Relaxed line height for easier reading.',
      },
    },
  },
};
