import { ArrowLeft } from 'lucide-react';
// 中文：整页设置标题和返回入口；不负责业务配置。
import type * as React from 'react';
import { useSettingsPageReturn } from 'renderer/app/SettingsPageNavigationFrame';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';

type SettingsPageHeaderProps = {
  /** 中文：位于标题行最右侧的常驻入口。 */
  trailingControl?: React.ReactNode;
  title: string;
  description: string;
  showNav?: boolean;
};

export const SettingsPageHeader: React.FC<SettingsPageHeaderProps> = ({
  title,
  description,
  showNav = true,
  trailingControl,
}) => {
  const onReturn = useSettingsPageReturn();
  return (
    <header className="app-drag flex items-center gap-4 pb-5">
      {showNav ? (
        <button
          type="button"
          data-testid="settings-back"
          className="app-no-drag rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-[var(--ui-neutral-hover)]"
          onClick={onReturn}
        >
          <ArrowLeft
            className="settings-back-icon"
            size={16}
            aria-hidden="true"
          />
          {SETTINGS_PAGE_TEXT.workspace.back}
        </button>
      ) : null}
      <div className="app-no-drag settings-page-heading">
        <h1 className="select-text text-lg font-semibold text-foreground">
          {title}
        </h1>
        <p className="mt-1 select-text text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {trailingControl ? (
        <div className="app-no-drag ml-auto">{trailingControl}</div>
      ) : null}
    </header>
  );
};
