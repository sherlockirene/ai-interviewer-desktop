import { describe, expect, it } from 'vitest';
import {
  createSettingsPageSectionSpecs,
  resolveSettingsSectionsByView,
} from '../SettingsPageSections';

describe('软件更新设置区', () => {
  it('出现在通用与外观分类中', () => {
    const sections = createSettingsPageSectionSpecs();
    const softwareUpdate = sections.find(section => section.id === 'software-update');

    expect(softwareUpdate).toBeDefined();
    expect(resolveSettingsSectionsByView(sections, 'general')).toContain(
      softwareUpdate
    );
  });
});
