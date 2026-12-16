import type React from 'react';

export interface TextProps {
  content: string;
  variant?: 'hero' | 'title' | 'subtitle' | 'body' | 'caption';
  color?: 'primary' | 'secondary' | 'muted' | 'accent';
  align?: 'left' | 'center' | 'right';
  truncate?: boolean;
  lines?: number;
  className?: string;
}

const variantClasses: Record<string, string> = {
  hero: 'text-2xl font-bold leading-tight',
  title: 'text-lg font-semibold leading-tight',
  subtitle: 'text-base font-medium leading-snug',
  body: 'text-sm font-normal leading-7',
  caption: 'text-xs leading-normal',
};

const colorClasses: Record<string, string> = {
  primary: 'text-[var(--ui-text-primary)]',
  secondary: 'text-[var(--ui-text-primary)]',
  muted: 'text-[var(--ui-text-secondary)]',
  accent: 'text-[var(--ui-status-info)]',
};

const alignClasses: Record<string, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export const Text: React.FC<TextProps> = ({
  content,
  variant = 'body',
  color = 'primary',
  align = 'left',
  truncate = false,
  lines,
  className,
}) => {
  const classes = [
    variantClasses[variant],
    colorClasses[color],
    alignClasses[align],
    truncate && lines ? `line-clamp-${lines}` : '',
    truncate && !lines ? 'truncate' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} data-text-variant={variant}>
      {content}
    </span>
  );
};
