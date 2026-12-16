// @vitest-environment jsdom
// 同源文字艺术的静态身份、主题与无障碍契约。
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArtWordCloud } from '../ArtWordCloud';
describe('动态文字艺术', () => {
  it('身份与云团分离、保留词条并使用主题色角色', () => {
    const { container, getByText, getByRole } = render(<ArtWordCloud headline="周航" tokens={[{ text: 'Java', source: 'skill', weight: 3, confidence: 1, fieldKey: 'java' }]} />);
    expect(getByRole('img', { name: '周航' })).toBeTruthy();
    expect(getByText('Java')).toBeTruthy();
    expect(container.querySelector('[data-art-identity]')).toBeTruthy();
    expect(container.querySelector('[data-art-word]')).toBeTruthy();
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 640 400');
    expect(container.querySelector('[data-art-word]')?.getAttribute('data-tone')).toBe('primary');
  });
});
