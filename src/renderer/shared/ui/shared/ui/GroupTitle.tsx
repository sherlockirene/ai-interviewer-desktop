// Shared group title with a consistent cyan prefix bar.
import type { ReactNode } from 'react';

export interface GroupTitleProps {
  title: ReactNode;
  description?: ReactNode;
  className?: string;
  titleClassName?: string;
}

const PREFIX_BAR_CLASS_NAME =
  'mt-0.5 inline-block h-4 w-1.5 shrink-0 rounded-full bg-[var(--ui-action)]';

const TITLE_CLASS_NAME =
  'select-text text-[length:var(--ui-font-size-13px)] font-semibold leading-5 text-foreground';

const DESCRIPTION_CLASS_NAME = 'mt-1 select-text text-xs text-muted-foreground';

export const GroupTitle = ({
  title,
  description,
  className,
  titleClassName,
}: GroupTitleProps) => {
  return (
    <div className={className}>
      <div className="flex items-start gap-2">
        <span
          className={PREFIX_BAR_CLASS_NAME}
          data-group-title-marker=""
          aria-hidden
        />
        <h2
          className={[TITLE_CLASS_NAME, titleClassName]
            .filter(Boolean)
            .join(' ')}
        >
          {title}
        </h2>
      </div>
      {description ? (
        <p className={DESCRIPTION_CLASS_NAME}>{description}</p>
      ) : null}
    </div>
  );
};
