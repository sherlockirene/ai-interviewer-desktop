// Shared single-line label field wrapper for settings controls.
import type { PropsWithChildren } from 'react';

export interface SettingsLabeledFieldProps extends PropsWithChildren {
  label: string;
  labelTitle?: string;
  className?: string;
  labelClassName?: string;
}

export const SettingsLabeledField = ({
  label,
  labelTitle,
  className,
  labelClassName,
  children,
}: SettingsLabeledFieldProps) => {
  return (
    <div className={['flex min-w-0 flex-col gap-1', className].filter(Boolean).join(' ')}>
      <span
        data-settings-field-label
        title={labelTitle ?? label}
        className={[
          'select-text truncate whitespace-nowrap text-[length:var(--ui-font-size-11px)] font-medium text-muted-foreground',
          labelClassName,
        ].filter(Boolean).join(' ')}
      >
        {label}
      </span>
      {children}
    </div>
  );
};
