// 中文：将字体选择放回通用与外观设置页，只模拟预览交互，不保存正式设置。
import 'i18n';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import {
  type InterfaceFontScale,
  toInterfaceFontStack,
} from 'renderer/shared/ui/theme/interfaceTypography';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import type { SettingsLanguagePreference } from 'renderer/store/settings/useSettingsStore';
import { SettingsPageSectionFrame } from '../SettingsPageSectionFrame';
import { SettingsPageSectionNav } from '../SettingsPageSectionNav';
import type { SettingsSectionNavItem } from '../SettingsPageSectionNav';
import { SettingsPageShell } from '../SettingsPageShell';
import { SettingsUiControlSection } from '../sections/common/ui/SettingsUiControlSection';
import { SettingsQuitConfirmSection } from '../sections/quit-confirm/SettingsQuitConfirmSectionSpec';

const SETTINGS_CATEGORIES: SettingsSectionNavItem[] = [
  { id: 'account', label: '账户与计费' },
  { id: 'general', label: '通用与外观' },
  { id: 'provider', label: 'AI 服务' },
  { id: 'behavior', label: '语音与采集' },
  { id: 'knowledge-base', label: '面试与记忆' },
  { id: 'shortcut', label: '快捷键' },
  { id: 'diagnostics', label: '高级与诊断' },
];

/** 中文：Storybook 只模拟正式页面外观，不替代真实字体目录接口。 */
export interface SettingsTypographyPreviewProps {
  /** 中文：预览页面初始字体；默认跟随系统。 */
  initialFontFamily?: string | null;
  /** 中文：预览页面初始字号比例；用于并排展示标准和最大字号状态。 */
  initialFontScale?: InterfaceFontScale;
  /** 中文：预览页面外观，切换不会写入正式设置。 */
  mode?: ThemePreferences['mode'];
  /** 中文：预览操作强调色，切换不会写入正式设置。 */
  accent?: ThemePreferences['accent'];
}

/** 中文：页面级预览证明字体行在通用与外观中的实际层级和密度。 */
export function SettingsTypographyPreview({
  initialFontFamily = null,
  initialFontScale = 100,
  mode = 'dark',
  accent = 'mint',
}: SettingsTypographyPreviewProps) {
  const [preferences, setPreferences] = useState<ThemePreferences>({
    mode,
    accent,
  });
  const [uiFontFamily, setUiFontFamily] = useState(initialFontFamily);
  const [uiFontScale, setUiFontScale] =
    useState<InterfaceFontScale>(initialFontScale);
  const [overlayOpacity, setOverlayOpacity] = useState(100);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [languagePreference, setLanguagePreference] =
    useState<SettingsLanguagePreference>('auto');
  const typographyPreviewStyle = {
    fontFamily: toInterfaceFontStack(uiFontFamily) ?? undefined,
    '--ui-font-scale': uiFontScale / 100,
  } as CSSProperties & { '--ui-font-scale': number };

  return (
    <ThemeScope
      preferences={preferences}
      systemDark={false}
      className="min-h-[100dvh] bg-background text-foreground"
    >
      <div
        className="min-h-[100dvh]"
        data-ui-font-scale={uiFontScale}
        data-testid="typography-preview-scale"
        style={typographyPreviewStyle}
      >
        <SettingsPageShell
          isEmbedded={false}
          header={
            <header className="flex h-14 items-center gap-4 border-b border-border px-5">
              <span className="text-sm font-semibold">设置</span>
            </header>
          }
          sectionNav={
            <SettingsPageSectionNav
              heading="设置分类"
              activeSectionId="general"
              items={SETTINGS_CATEGORIES}
              onChange={() => undefined}
            />
          }
        >
          <div className="w-full">
            <header className="mb-8">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                通用与外观
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                调整界面显示与日常使用偏好。
              </p>
            </header>

            <SettingsPageSectionFrame sectionId="quit-confirm">
              <SettingsQuitConfirmSection />
            </SettingsPageSectionFrame>

            <SettingsPageSectionFrame sectionId="ui-control">
              <SettingsUiControlSection
                themePreferences={preferences}
                onThemePreferencesChange={setPreferences}
                uiFontFamily={uiFontFamily}
                onUiFontFamilyChange={setUiFontFamily}
                uiFontScale={uiFontScale}
                onUiFontScaleChange={setUiFontScale}
                overlayOpacity={overlayOpacity}
                alwaysOnTop={alwaysOnTop}
                languagePreference={languagePreference}
                onOverlayOpacityChange={setOverlayOpacity}
                onToggleAlwaysOnTop={() => setAlwaysOnTop(value => !value)}
                onLanguagePreferenceChange={setLanguagePreference}
              />
            </SettingsPageSectionFrame>
          </div>
        </SettingsPageShell>
      </div>
    </ThemeScope>
  );
}
