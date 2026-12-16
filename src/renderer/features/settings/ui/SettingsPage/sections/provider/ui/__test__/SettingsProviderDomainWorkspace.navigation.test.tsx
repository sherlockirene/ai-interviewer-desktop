// @vitest-environment jsdom
// OCR 通知定位只切换设置页签，通知目标消费后页签应保持。
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SettingsProviderDomainWorkspace } from '../SettingsProviderDomainWorkspace';

it('OCR 定位目标被消费后仍停留在 OCR 页签', () => {
  const sections = (['text', 'ocr'] as const).map(id => ({ id, title: id, empty: '', count: 1, renderProviders: () => [<span key={id}>{id} 内容</span>] }));
  const view = render(<SettingsProviderDomainWorkspace sections={sections} sttSwitchLocked={false} sttSwitchLockedHint="" navigationTarget={{ section: 'provider', domain: 'ocr' }} />);
  expect(screen.getByTestId('settings-provider-tab-ocr').getAttribute('aria-selected')).toBe('true');
  view.rerender(<SettingsProviderDomainWorkspace sections={sections} sttSwitchLocked={false} sttSwitchLockedHint="" navigationTarget={null} />);
  expect(screen.getByTestId('settings-provider-tab-ocr').getAttribute('aria-selected')).toBe('true');
});
