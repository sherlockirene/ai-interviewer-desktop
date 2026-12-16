// @vitest-environment jsdom
// 三方案必须展示真正中心词，且星群装饰不污染可访问内容。
import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CenteredWordCloud } from '../CenteredWordCloud';
afterEach(cleanup);
describe('中心词预览', () => {
  for (const variant of ['nebula', 'constellation', 'garden'] as const) it(`${variant} 稳定中心与分类文字均存在`, () => {
    const { container, getByRole } = render(<CenteredWordCloud headline="周航" variant={variant} tokens={[{ text: 'Java', source: 'skill', weight: 3, confidence: 1, fieldKey: 'java' }]} />);
    expect(getByRole('img', { name: '周航' })).toBeTruthy();
    expect(container.querySelector('[data-center-word]')?.textContent).toBe('周航');
    expect(container.querySelector('[data-center-word]')?.getAttribute('x')).toBe('320');
    expect(container.querySelector('[data-centered-word]')?.textContent).toBe('Java');
    expect(container.querySelector('[data-cloud-style]')?.getAttribute('data-cloud-style')).toBe(variant);
  });
});
