// 中文：设置分类导航只修改展示位置，不修改设置值或能力绑定。
import {
  CircleUser,
  Database,
  Keyboard,
  Mic,
  Settings2,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { SETTINGS_PAGE_TEXT } from './text/settingsPageText';

/** 中文：分类身份和本地化名称；身份沿用通知定位的区段契约。 */
export interface SettingsSectionNavItem {
  id: string;
  label: string;
}

/** 中文：导航的当前展示分类与切换回调，均与业务选择独立。 */
interface SettingsPageSectionNavProps {
  heading: string;
  activeSectionId: string;
  items: SettingsSectionNavItem[];
  onChange: (sectionId: string) => void;
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  general: Settings2,
  provider: Sparkles,
  behavior: Mic,
  'knowledge-base': Database,
  shortcut: Keyboard,
  diagnostics: SlidersHorizontal,
  account: CircleUser,
};

export const SettingsPageSectionNav = ({
  heading,
  activeSectionId,
  items,
  onChange,
}: SettingsPageSectionNavProps) => {
  const [query, setQuery] = useState('');
  const visibleItems = items.filter(item =>
    item.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );
  return (
    <nav className="settings-workspace-nav" aria-label={heading}>
      <input
        type="search"
        aria-label={SETTINGS_PAGE_TEXT.workspace.search}
        placeholder={SETTINGS_PAGE_TEXT.workspace.search}
        value={query}
        onChange={event => setQuery(event.target.value)}
      />
      <div role="tablist" aria-label={heading} aria-orientation="vertical">
        {visibleItems.map(item => {
          const Icon = CATEGORY_ICONS[item.id] ?? Settings2;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeSectionId === item.id}
              data-testid={`settings-section-nav-${item.id}`}
              data-account={item.id === 'account' || undefined}
              onClick={() => onChange(item.id)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
        {visibleItems.length === 0 ? (
          <p>{SETTINGS_PAGE_TEXT.workspace.emptySearch}</p>
        ) : null}
      </div>
    </nav>
  );
};
