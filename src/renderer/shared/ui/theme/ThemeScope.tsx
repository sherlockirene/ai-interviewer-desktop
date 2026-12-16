// 局部主题展示入口；不读取或持久化业务状态。
import * as React from 'react';
import { ThemePortalHostContext } from './themePortalHost';
import { resolveThemePreferences } from './themePreferences';
import type { ThemePreferences } from './themeTypes';

/** 局部主题作用域参数。 */
export interface ThemeScopeProps {
  /** 展示偏好，由外部提供。 */
  preferences?: Partial<ThemePreferences>;
  /** 外部系统明暗值，仅用于 system 偏好解析。 */
  systemDark?: boolean;
  /** 既有真实组件，不以主题为 key 重建。 */
  children: React.ReactNode;
  /** 展示布局类，不包含业务行为。 */
  className?: string;
}

export function ThemeScope({
  preferences,
  systemDark = false,
  children,
  className,
}: ThemeScopeProps) {
  const theme = resolveThemePreferences(preferences, systemDark);
  const [portalHost, setPortalHost] = React.useState<HTMLDivElement | null>(
    null
  );
  return (
    <div
      data-ui-theme=""
      data-theme-mode={theme.mode}
      data-theme-accent={theme.accent}
      className={className}
    >
      <ThemePortalHostContext.Provider value={portalHost}>
        {children}
      </ThemePortalHostContext.Provider>
      <div data-theme-portal-host="" ref={setPortalHost} />
    </div>
  );
}
