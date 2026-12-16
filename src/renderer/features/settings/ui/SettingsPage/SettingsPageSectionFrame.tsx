// Shared section frame for top-level settings group boundaries.
import type { ReactNode } from 'react';

import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

interface SettingsPageSectionFrameProps {
  sectionId: string;
  children: ReactNode;
  /** 中文：平铺区段只保留内容自身卡片，不额外绘制外层容器。 */
  appearance?: 'card' | 'plain';
}

const SECTION_TEST_ID_MAP: Record<string, string> = {
  behavior: 'settings-audio-section',
};

export const SettingsPageSectionFrame = ({
  sectionId,
  children,
  appearance = 'card',
}: SettingsPageSectionFrameProps) => {
  const plain = appearance === 'plain';
  return (
    <div
      data-settings-section-frame={sectionId}
      data-appearance={appearance}
      data-testid={SECTION_TEST_ID_MAP[sectionId]}
      className={[
        'settings-section-frame space-y-3',
        plain ? '' : 'rounded-xl px-4 py-4',
        plain ? '' : UI_SURFACE.surface1,
        plain ? '' : UI_SURFACE.ring,
      ].join(' ')}
    >
      {children}
    </div>
  );
};
