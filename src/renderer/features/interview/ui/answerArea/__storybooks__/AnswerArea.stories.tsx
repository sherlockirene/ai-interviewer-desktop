// Storybook stories for the AnswerArea content states.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { AnswerArea } from 'renderer/features/interview/ui';

const meta = {
  title: 'Renderer/Components/AnswerArea/AnswerArea',
  component: AnswerArea,
  tags: ['autodocs'],
  args: {
    aiStatus: 'idle',
    answer: undefined,
  },
} satisfies Meta<typeof AnswerArea>;

export default meta;

type Story = StoryObj<typeof meta>;

export const IdleSkeleton: Story = {
  args: {
    aiStatus: 'idle',
  },
};

export const CapturingSkeleton: Story = {
  args: {
    aiStatus: 'idle',
  },
};

export const RequestingSkeleton: Story = {
  args: {
    aiStatus: 'requesting',
  },
};

export const StreamingPartial: Story = {
  args: {
    aiStatus: 'streaming',
    streamState: {
      phase: 'streaming',
      partialAnswer: {
        summary: 'The candidate should emphasize measurable outcomes first.',
        keyPoints: [
          'Start from impact metrics.',
          'Call out trade-off decisions.',
        ],
        explanation: 'Use concrete examples and avoid generic claims.',
        fieldStatus: {
          summary: 'streaming',
          keyPoints: 'streaming',
          explanation: 'pending',
        },
      },
      deltaCount: 1,
    },
  },
};

export const QaCardStreaming: Story = {
  args: {
    aiStatus: 'streaming',
    surfaceVariant: 'qa-card',
    streamState: {
      phase: 'streaming',
      partialAnswer: {
        summary: '正在生成回答内容，已生成的部分会逐步显示。',
        keyPoints: ['保留已完成要点', '继续生成解释文本'],
        explanation: '迁移方案需要同时考虑数据一致性与流量切换。',
        reasoning: '先确定容灾目标，再逐步验证数据复制和切换策略。',
        fieldStatus: {
          summary: 'done',
          keyPoints: 'done',
          explanation: 'streaming',
        },
      },
      deltaCount: 1,
    },
  },
};

export const StreamingSummaryDoneKeyPointsStreaming: Story = {
  args: {
    aiStatus: 'streaming',
    streamState: {
      phase: 'streaming',
      partialAnswer: {
        summary: 'Use virtualization for large interview timelines.',
        keyPoints: ['Window long lists to reduce render cost.'],
        explanation: '',
        fieldStatus: {
          summary: 'done',
          keyPoints: 'streaming',
          explanation: 'pending',
        },
      },
      deltaCount: 1,
    },
  },
};

export const StreamingExplanationStreaming: Story = {
  args: {
    aiStatus: 'streaming',
    streamState: {
      phase: 'streaming',
      partialAnswer: {
        summary: 'Prioritize measurable impact before implementation details.',
        keyPoints: [
          'Start with business impact and risk.',
          'Use one concrete architecture trade-off.',
        ],
        explanation:
          'Use a short STAR sequence. Describe the **constraint**, the chosen',
        fieldStatus: {
          summary: 'done',
          keyPoints: 'done',
          explanation: 'streaming',
        },
      },
      deltaCount: 1,
    },
  },
};

export const StreamingFallbackBatch: Story = {
  args: {
    aiStatus: 'streaming',
    streamState: {
      phase: 'fallback_batch',
      partialAnswer: {
        summary: 'Streaming degraded, completing with stable mode.',
        keyPoints: [
          'Preserve partial content.',
          'Finalize with batch response.',
        ],
        explanation: '',
        fieldStatus: {
          summary: 'done',
          keyPoints: 'streaming',
          explanation: 'pending',
        },
      },
      deltaCount: 1,
      fallbackReason: 'stream_failed',
    },
  },
};

export const SuccessWithExplanation: Story = {
  args: {
    aiStatus: 'completed',
    answer: {
      summary: 'Use memoization and batching to minimize re-renders.',
      keyPoints: [
        'Split long lists into windowed sections.',
        'Memoize row components to avoid repeated renders.',
        'Batch state updates during rapid input changes.',
      ],
      explanation:
        'When rendering large lists, virtualize to avoid mounting thousands of rows.\n\n```tsx\nconst Row = React.memo(function Row({ item }: { item: Item }) {\n  return <div>{item.label}</div>\n});\n```\n\nCombine virtualization with memoization for smoother scrolling.',
    },
  },
};

export const FailedState: Story = {
  args: {
    aiStatus: 'failed',
  },
};

export const SuccessDenseKeyPoints: Story = {
  args: {
    aiStatus: 'completed',
    answer: {
      summary:
        'Prioritize the riskiest assumptions first, then run short experiments with explicit pass/fail thresholds.',
      keyPoints: [
        'Define a measurable risk hypothesis.',
        'Set a one-week experiment window.',
        'Collect only decision-critical metrics.',
        'Predefine stop/iterate/scale gates.',
        'Review with product + engineering together.',
      ],
      explanation: 'Use the shortest possible feedback loops.',
    },
  },
};

export const SuccessWithoutKeyPoints: Story = {
  args: {
    aiStatus: 'completed',
    answer: {
      summary:
        'Focus on one bottleneck at a time and validate impact before broad rollout.',
      keyPoints: [],
      explanation: '',
    },
  },
};

export const ExplanationMarkdownOpen: Story = {
  args: {
    aiStatus: 'completed',
    defaultExplanationOpen: true,
    answer: {
      summary: 'Markdown explanation with code highlighting.',
      keyPoints: ['Supports GFM lists', 'Supports fenced code blocks'],
      explanation:
        'Use **bold** text and `inline code`.\n\n- first point\n- second point\n\n```ts\nfunction sum(a: number, b: number) {\n  return a + b;\n}\n```\n\n[Open docs](https://example.com)',
    },
  },
};

export const ExplanationMarkdownSanitized: Story = {
  args: {
    aiStatus: 'completed',
    defaultExplanationOpen: true,
    answer: {
      summary: 'Unsafe html and script links should be sanitized.',
      keyPoints: ['No script execution', 'No javascript links'],
      explanation:
        '<script>alert("xss")</script>\n\n[malicious](javascript:alert(1))',
    },
  },
};

export const SummaryAndKeyPointsMarkdown: Story = {
  args: {
    aiStatus: 'completed',
    answer: {
      summary:
        'Use **caching** and _batching_ for stable latency.\n\n`p95` should be tracked continuously.',
      keyPoints: [
        'Add a `CDN` layer for static assets.',
        'Use **request coalescing** to reduce duplicate backend hits.',
        'Monitor [SLO dashboard](https://example.com) before rollout.',
      ],
      explanation: '',
    },
    defaultExplanationOpen: false,
  },
};

export const WithReasoning: Story = {
  args: {
    aiStatus: 'completed',
    defaultExplanationOpen: true,
    answer: {
      summary: 'Use token buckets for rate limiting.',
      keyPoints: [
        'Limit bursts with a fixed bucket size.',
        'Enforce average rate with token refill.',
      ],
      explanation:
        'Token buckets allow controlled bursts while maintaining average rate limits.',
      reasoning:
        'First, I considered the core requirements: we need to handle burst traffic while enforcing an average rate. Rate limiting can be done with several algorithms: fixed window, sliding window, leaky bucket, or token bucket. For API throttling, token bucket is ideal because it allows controlled bursts (which is often desirable for user experience) while still enforcing the long-term average rate. The alternative—leaky bucket—would smooth traffic too aggressively.',
    },
  },
};

export const ReasoningStreaming: Story = {
  args: {
    aiStatus: 'streaming',
    streamState: {
      phase: 'streaming',
      partialAnswer: {
        summary: 'Use token buckets for rate limiting.',
        keyPoints: ['Limit bursts with a fixed bucket size.'],
        explanation: '',
        reasoning:
          'First, I considered the core requirements: we need to handle burst traffic while enforcing an average rate. Rate limiting can be done with several algorithms: fixed window, sliding window, leaky bucket, or token bucket.',
        fieldStatus: {
          summary: 'streaming',
          keyPoints: 'streaming',
          explanation: 'pending',
        },
      },
      deltaCount: 1,
    },
  },
};

export const StoppedWithPartialAnswer: Story = {
  args: {
    aiStatus: 'stopped',
    answer: {
      summary: 'Partial summary from stopped generation.',
      keyPoints: ['Partial point 1', 'Partial point 2'],
      explanation: 'Partial explanation from stopped stream.',
    },
  },
};
