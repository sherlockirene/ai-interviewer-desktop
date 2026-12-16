import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';

const DEMO_ITEMS = Array.from({ length: 30 }, (_, i) => ({
  id: `demo-${i + 1}`,
  title: `条目 ${i + 1}`,
  body: '这是一段示例内容，用于展示滚动条在不同样式下的表现效果。内容足够长以触发滚动行为。',
}));

const CARD_ITEMS = Array.from({ length: 15 }, (_, i) => ({
  id: `card-${i + 1}`,
  title: `卡片 ${i + 1}`,
  subtitle: '水平滚动内容',
}));

const LIST_ITEMS = Array.from({ length: 30 }, (_, i) => ({
  id: `list-${i + 1}`,
  text: `列表项 ${i + 1} - 滚动查看效果`,
}));

// 滚动条样式展示组件
const ScrollbarShowcase = () => {
  const [activeStyle, setActiveStyle] = useState<'minimal' | 'rounded' | 'overlay' | 'default'>('default');

  const styleOptions = [
    { key: 'default', label: '默认系统样式', desc: '当前浏览器默认滚动条' },
    { key: 'minimal', label: '极简细线', desc: '3-4px 宽度，hover 显现' },
    { key: 'rounded', label: '圆角填充', desc: '6-8px 圆角，主题色调' },
    { key: 'overlay', label: '悬浮叠加', desc: '悬浮在内容边缘，hover 展开' },
  ] as const;

  const getScrollbarClass = () => {
    if (activeStyle === 'default') return '';
    return `custom-scrollbar ${activeStyle}`;
  };

  return (
    <div className="p-6 space-y-6">
      {/* 样式选择器 */}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold">选择滚动条样式</h3>
        <div className="flex flex-wrap gap-3">
          {styleOptions.map((option) => (
            <button
              key={option.key}
              onClick={() => setActiveStyle(option.key)}
              className={`px-4 py-2 rounded-lg border transition-all text-left ${
                activeStyle === option.key
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border hover:border-primary/50'
              }`}
            >
              <div className="font-medium">{option.label}</div>
              <div className="text-xs text-muted-foreground">{option.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 双主题对比 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 亮色主题 */}
        <div className="space-y-2">
          <h4 className="font-medium text-sm text-muted-foreground">亮色主题</h4>
          <div className="h-80 rounded-xl border border-border bg-background overflow-hidden">
            <div className={`h-full overflow-y-auto p-4 space-y-4 ${getScrollbarClass()}`}>
              {DEMO_ITEMS.slice(0, 20).map((item) => (
                <div key={item.id} className="p-4 rounded-lg bg-muted/50">
                  <h4 className="font-medium mb-2">{item.title}</h4>
                  <p className="text-sm text-muted-foreground">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 暗色主题 */}
        <div className="space-y-2">
          <h4 className="font-medium text-sm text-muted-foreground">暗色主题</h4>
          <div className="h-80 rounded-xl border border-border bg-background overflow-hidden dark">
            <div className={`h-full overflow-y-auto p-4 space-y-4 ${getScrollbarClass()}`}>
              {DEMO_ITEMS.slice(0, 20).map((item) => (
                <div key={item.id} className="p-4 rounded-lg bg-muted/50">
                  <h4 className="font-medium mb-2">{item.title}</h4>
                  <p className="text-sm text-muted-foreground">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 水平滚动示例 */}
      <div className="space-y-2">
        <h4 className="font-medium text-sm text-muted-foreground">水平滚动示例</h4>
        <div className="rounded-xl border border-border bg-background overflow-hidden p-4">
          <div className={`flex gap-4 overflow-x-auto pb-2 ${getScrollbarClass()}`}>
            {CARD_ITEMS.map((item) => (
              <div
                key={item.id}
                className="flex-shrink-0 w-48 p-4 rounded-lg bg-muted/50"
              >
                <div className="font-medium">{item.title}</div>
                <div className="text-sm text-muted-foreground">{item.subtitle}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// 各样式独立展示
const StyleDemo = ({ style }: { style: 'minimal' | 'rounded' | 'overlay' }) => {
  return (
    <div className="p-6">
      <div className="h-96 rounded-xl border border-border bg-background overflow-hidden">
        <div className={`h-full overflow-y-auto p-4 space-y-3 custom-scrollbar ${style}`}>
          {LIST_ITEMS.map((item) => (
            <div key={item.id} className="p-3 rounded bg-muted/40 text-sm">
              {item.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const meta: Meta<typeof ScrollbarShowcase> = {
  title: 'Design System/Scrollbar Styles',
  component: ScrollbarShowcase,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: '滚动条样式方案对比，支持亮色/暗色双主题',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

// 主展示故事：可切换对比
export const AllStylesComparison: Story = {
  render: () => <ScrollbarShowcase />,
};

// 各样式独立展示
export const MinimalStyle: Story = {
  render: () => <StyleDemo style="minimal" />,
  parameters: {
    docs: {
      description: {
        story: '极简细线风格：3-4px 宽度，平时半透明，hover 时显现',
      },
    },
  },
};

export const RoundedStyle: Story = {
  render: () => <StyleDemo style="rounded" />,
  parameters: {
    docs: {
      description: {
        story: '圆角填充风格：6-8px 圆角，使用主题色调',
      },
    },
  },
};

export const OverlayStyle: Story = {
  render: () => <StyleDemo style="overlay" />,
  parameters: {
    docs: {
      description: {
        story: '悬浮叠加风格：悬浮在内容边缘，hover 时展开显示',
      },
    },
  },
};
