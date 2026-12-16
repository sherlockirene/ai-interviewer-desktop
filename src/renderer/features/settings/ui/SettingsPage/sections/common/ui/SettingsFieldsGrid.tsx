// Shared multi-column fields grid for settings sections.
import type { PropsWithChildren } from 'react';

export interface SettingsFieldsGridProps extends PropsWithChildren {
  className?: string;
  columns?: 1 | 2 | 3 | 4;
}

export const SettingsFieldsGrid = ({
  children,
  className,
  columns = 2,
}: SettingsFieldsGridProps) => {
  const columnClassName =
    columns === 4 ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4' :
    columns === 3 ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' :
    columns === 2 ? 'grid-cols-1 md:grid-cols-2' :
    'grid-cols-1';
  return (
    <div className={['grid gap-3', columnClassName, className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
};
