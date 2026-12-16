import type { Meta, StoryObj } from '@storybook/react';
import { LoadingIndicator } from '../LoadingIndicator';

const LoadingIndicatorShowcase = () => {
  return (
    <div className="p-8 space-y-12 bg-zinc-900 min-h-screen text-white">
      <h1 className="text-2xl font-bold">Loading Indicator Variants</h1>
      <p className="text-zinc-400">Select the variant that works best for both session list (vertical) and card timeline (horizontal).</p>

      {/* Variant A: Spinner */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-200">A. Loader2 Spinner</h2>
        <div className="flex gap-8">
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Vertical (Session List)</p>
            <div className="w-48 h-32 bg-zinc-800 rounded-lg flex flex-col items-end justify-end p-2">
              <LoadingIndicator variant="spinner" size="md" label="Loading more..." orientation="vertical" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Horizontal (Timeline)</p>
            <div className="w-64 h-16 bg-zinc-800 rounded-lg flex items-center p-2">
              <LoadingIndicator variant="spinner" size="sm" label="Loading..." orientation="horizontal" />
            </div>
          </div>
        </div>
      </section>

      {/* Variant B: Bouncing Dots */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-200">B. Bouncing Dots</h2>
        <div className="flex gap-8">
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Vertical (Session List)</p>
            <div className="w-48 h-32 bg-zinc-800 rounded-lg flex flex-col items-end justify-end p-2">
              <LoadingIndicator variant="dots" size="md" label="Loading more..." orientation="vertical" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Horizontal (Timeline)</p>
            <div className="w-64 h-16 bg-zinc-800 rounded-lg flex items-center p-2">
              <LoadingIndicator variant="dots" size="sm" orientation="horizontal" />
            </div>
          </div>
        </div>
      </section>

      {/* Variant C: Shimmer Skeleton */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-200">C. Shimmer Skeleton</h2>
        <div className="flex gap-8">
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Vertical (Session List — item shape)</p>
            <div className="w-48 bg-zinc-800 rounded-lg flex flex-col gap-1.5 p-2">
              <LoadingIndicator variant="shimmer" size="md" count={3} shape="item" orientation="vertical" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Horizontal (Timeline — circle shape)</p>
            <div className="w-64 h-16 bg-zinc-800 rounded-lg flex items-center gap-1 p-2">
              <LoadingIndicator variant="shimmer" size="sm" count={5} shape="circle" orientation="horizontal" />
            </div>
          </div>
        </div>
      </section>

      {/* Variant D: Breathe Pulse */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-zinc-200">D. Breathe Pulse</h2>
        <div className="flex gap-8">
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Vertical (Session List)</p>
            <div className="w-48 h-32 bg-zinc-800 rounded-lg flex flex-col items-end justify-end p-2">
              <LoadingIndicator variant="breathe" size="md" label="Loading more..." orientation="vertical" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 uppercase">Horizontal (Timeline)</p>
            <div className="w-64 h-16 bg-zinc-800 rounded-lg flex items-center p-2">
              <LoadingIndicator variant="breathe" size="sm" orientation="horizontal" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

const meta: Meta<typeof LoadingIndicatorShowcase> = {
  title: 'Shared/LoadingIndicator',
  component: LoadingIndicatorShowcase,
};

export default meta;
type Story = StoryObj<typeof LoadingIndicatorShowcase>;

export const AllVariants: Story = {};
