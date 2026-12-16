// HeaderBar renders the overlay header layout with navigation and controls.
import { createI18nTextProxy } from 'i18n/proxyText';
import { Link } from 'react-router-dom';

interface HeaderBarNavItem {
  label: string;
  to: string;
}

interface HeaderBarProps {
  title: string;
  description: string;
  appNavItems: HeaderBarNavItem[];
  navigationItems: string[];
}

const HEADER_BAR_TEXT_FALLBACK = {
  labels: {
    navigation: 'Navigation',
  },
} as const;

const TEXT = createI18nTextProxy('common', 'headerBar', HEADER_BAR_TEXT_FALLBACK);

export function HeaderBar({
  title,
  description,
  appNavItems,
  navigationItems,
}: HeaderBarProps) {
  return (
    <header className="rounded-xl border border-border/60 bg-background/80 p-4 shadow-sm backdrop-blur">
      <h1 className="select-text text-lg font-semibold text-foreground">
        {title}
      </h1>
      <p className="mt-1 select-text text-sm text-muted-foreground">
        {description}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
        <nav className="flex flex-wrap items-center gap-2">
          {appNavItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-md border border-border/60 bg-muted/30 px-2 py-1 transition hover:bg-muted/50"
            >
              <span className="select-text">{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          {navigationItems.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="select-text">{TEXT.labels.navigation}</span>
              <div className="flex flex-wrap items-center gap-2">
                {navigationItems.map((label) => (
                  <span
                    key={label}
                    className="select-text rounded-md border border-border/60 bg-muted/20 px-2 py-1"
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
