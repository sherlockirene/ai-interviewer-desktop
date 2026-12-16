import type React from 'react';

export interface FieldGroupProps {
  title: string;
  children: React.ReactNode;
  layout?: 'vertical' | 'horizontal';
  className?: string;
}

export const FieldGroup: React.FC<FieldGroupProps> = ({
  title,
  children,
  layout = 'vertical',
  className,
}) => {
  const classes = ['space-y-4', className].filter(Boolean).join(' ');

  return (
    <div className={classes} data-field-group>
      <h3 className="text-sm font-semibold text-[var(--ui-text-primary)] uppercase tracking-wider">
        {title}
      </h3>
      <div className={layout === 'horizontal' ? 'flex gap-4' : 'space-y-2'}>
        {children}
      </div>
    </div>
  );
};
