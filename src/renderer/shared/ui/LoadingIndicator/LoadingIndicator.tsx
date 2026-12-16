import { Loader2 } from 'lucide-react';

export type LoadingVariant = 'spinner' | 'dots' | 'shimmer' | 'breathe';

export interface LoadingIndicatorProps {
  variant?: LoadingVariant;
  size?: 'sm' | 'md';
  label?: string;
  orientation?: 'horizontal' | 'vertical';
  /** Number of shimmer placeholder elements to render (only applies to shimmer variant). */
  count?: number;
  /** Shape of shimmer placeholders (only applies to shimmer variant). */
  shape?: 'bar' | 'circle' | 'item';
  /**
   * When true, renders only the variant content without the wrapper div.
   * Use this when shimmer items need to be direct children of a parent
   * container (e.g., inside a flex-col items list) to inherit the same
   * width as real items.
   */
  bare?: boolean;
}

const SpinnerVariant = ({ size }: { size: 'sm' | 'md' }) => (
  <Loader2
    className={`animate-spin ${size === 'sm' ? 'h-3 w-3' : 'h-4 w-4'} text-[var(--ui-text-secondary)]`}
  />
);

const DotsVariant = ({ size }: { size: 'sm' | 'md' }) => {
  const dotSize = size === 'sm' ? 'w-1 h-1' : 'w-1.5 h-1.5';
  return (
    <div className="flex gap-0.5">
      <div
        className={`${dotSize} rounded-full bg-[var(--ui-surface-raised)] animate-bounce`}
        style={{ animationDelay: '0ms' }}
      />
      <div
        className={`${dotSize} rounded-full bg-[var(--ui-surface-raised)] animate-bounce`}
        style={{ animationDelay: '150ms' }}
      />
      <div
        className={`${dotSize} rounded-full bg-[var(--ui-surface-raised)] animate-bounce`}
        style={{ animationDelay: '300ms' }}
      />
    </div>
  );
};

const SHIMMER_BAR_CLASS: Record<'sm' | 'md', string> = {
  sm: 'h-2 w-16',
  md: 'h-8 w-full',
};
const SHIMMER_CIRCLE_CLASS: Record<'sm' | 'md', string> = {
  sm: 'h-5 w-5',
  md: 'h-8 w-8',
};

const ShimmerElement = ({
  size,
  shape,
}: { size: 'sm' | 'md'; shape: 'bar' | 'circle' | 'item' }) => {
  if (shape === 'item') {
    return (
      <div className="w-full min-h-[52px] rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2.5 overflow-hidden relative">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-[var(--ui-border)] to-transparent" />
      </div>
    );
  }
  return (
    <div
      className={`bg-[var(--ui-surface-raised)] overflow-hidden relative ${
        shape === 'circle'
          ? `${SHIMMER_CIRCLE_CLASS[size]} rounded-full`
          : `${SHIMMER_BAR_CLASS[size]} rounded`
      }`}
    >
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-[var(--ui-border)] to-transparent" />
    </div>
  );
};

const ShimmerVariant = ({
  size,
  count = 1,
  shape = 'bar',
}: {
  size: 'sm' | 'md';
  count?: number;
  shape?: 'bar' | 'circle' | 'item';
}) => {
  if (count <= 1) {
    return <ShimmerElement size={size} shape={shape} />;
  }
  return (
    <div
      className={
        shape === 'circle'
          ? 'flex items-center gap-1'
          : 'flex flex-col gap-1.5 w-full'
      }
    >
      {Array.from({ length: count }, (_, i) => (
        <ShimmerElement
          // biome-ignore lint/suspicious/noArrayIndexKey: static shimmer placeholders never reorder
          key={`shimmer-${shape}-${i}`}
          size={size}
          shape={shape}
        />
      ))}
    </div>
  );
};

const BreatheVariant = ({ size }: { size: 'sm' | 'md' }) => (
  <div
    className={`dock-breathe ${size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5'} rounded-full bg-[var(--ui-status-info)]`}
  />
);

export const LoadingIndicator = ({
  variant = 'shimmer',
  size = 'sm',
  label,
  orientation = 'vertical',
  count = 1,
  shape = 'bar',
  bare = false,
}: LoadingIndicatorProps) => {
  const isHorizontal = orientation === 'horizontal';

  const renderVariant = () => {
    switch (variant) {
      case 'spinner':
        return <SpinnerVariant size={size} />;
      case 'dots':
        return <DotsVariant size={size} />;
      case 'shimmer':
        return <ShimmerVariant size={size} count={count} shape={shape} />;
      case 'breathe':
        return <BreatheVariant size={size} />;
    }
  };

  if (bare) {
    return (
      <>
        {renderVariant()}
        {label && (
          <span
            className={`${size === 'sm' ? 'text-xs' : 'text-sm'} text-[var(--ui-text-subtle)]`}
          >
            {label}
          </span>
        )}
      </>
    );
  }

  return (
    <div
      className={`flex items-center gap-1.5 ${isHorizontal ? 'flex-row' : 'flex-col'}`}
    >
      {renderVariant()}
      {label && (
        <span
          className={`${size === 'sm' ? 'text-xs' : 'text-sm'} text-[var(--ui-text-subtle)]`}
        >
          {label}
        </span>
      )}
    </div>
  );
};
