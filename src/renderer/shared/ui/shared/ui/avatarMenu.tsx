import type * as React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from 'renderer/shared/utils/cn';

export interface AvatarMenuProps {
  onSettings: () => void;
  onLogout: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export const AvatarMenu = ({
  onSettings,
  onLogout,
  className,
  style,
  ...props
}: AvatarMenuProps) => {
  const { t } = useTranslation('common');

  return (
    <div
      className={cn(
        'absolute right-0 mt-2 w-40 bg-opacity-60 backdrop-blur-sm rounded-lg shadow-lg overflow-hidden z-10',
        className
      )}
      {...props}
    >
      <button
        onClick={onSettings}
        className="w-full text-left px-4 py-2.5 hover:bg-opacity-20"
      >
        {t('avatarMenu.settings')}
      </button>
      <button
        onClick={onLogout}
        className="w-full text-left px-4 py-2 hover:bg-opacity-20"
      >
        {t('avatarMenu.logout')}
      </button>
    </div>
  );
};
