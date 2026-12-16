// 中文：独立宣传预览；内部画布与营销外壳位于不同 window。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Suspense, lazy } from 'react';
import { ProductStage } from './ProductStage';
import { ProductStageGuideCard } from './ProductStageGuideCard';
const ProductStageApplication = lazy(() =>
  import('./ProductStageApplication').then(module => ({
    default: module.ProductStageApplication,
  }))
);
const meta = {
  id: 'marketing-product-stage',
  title: 'Experimental/Marketing/Product Stage',
  component: ProductStage,
  parameters: { layout: 'fullscreen', controls: { disable: true } },
} satisfies Meta<typeof ProductStage>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Cinematic: Story = { name: '产品舞台 · 镜头介绍' };
export const Explore: Story = {
  name: '产品舞台 · 自由探索',
  args: { autoPlay: false },
};
export const GuidedNarrationCard: Story = {
  name: '产品舞台 · 自动讲解卡',
  render: () => (
    <div
      style={{
        minHeight: '100dvh',
        padding: 32,
        display: 'grid',
        placeItems: 'center',
        background: '#101512',
      }}
    >
      <ProductStageGuideCard
        step="evidence"
        action="回到回答现场，找到值得放大的优势与下一步"
        durationMs={7200}
        timingKey={1}
        cueReady
        paused={false}
        onTogglePause={() => undefined}
        onTakeover={() => undefined}
      />
    </div>
  ),
};
export const ErrorState: Story = {
  name: '产品舞台 · 加载失败',
  args: { failure: true },
};
export const Application: Story = {
  name: '内部正式应用画布',
  render: () => (
    <Suspense fallback={null}>
      <ProductStageApplication />
    </Suspense>
  ),
};

/** 官网宿主提供首屏文案与 CTA；此入口只交付可交互软件和章节导览。 */
export const Website: Story = {
  name: '官网嵌入入口',
  render: () => (
    <ProductStage
      embedded
      websiteRun={new URLSearchParams(location.search).get('websiteRun') ?? ''}
    />
  ),
};
