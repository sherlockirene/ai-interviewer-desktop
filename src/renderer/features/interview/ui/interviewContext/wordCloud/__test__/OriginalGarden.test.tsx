// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InterviewContextWordCloudPanel } from '../InterviewContextWordCloudPanel';
import { OriginalGardenWordCloud } from '../OriginalGardenWordCloud';

describe('原版词云与花园背景', () => {
  it.each(['ink', 'pearl', 'edge'] as const)('浅色 %s 材质保留相同词条、中心和连线', treatment => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(<OriginalGardenWordCloud entity="resume" structuredInfo={{ name: '周航', coreSkills: ['Java', 'Redis', 'Go'] }} {...{ lightTreatment: treatment }} />);
    expect(container.querySelector('[data-light-treatment]')?.getAttribute('data-light-treatment')).toBe(treatment);
    expect(container.querySelector('[data-cloud-headline]')?.textContent).toBe('周航');
    expect(container.querySelectorAll('[data-cloud-token]')).toHaveLength(3);
    expect(container.querySelector('[data-cloud-edge]')).not.toBeNull();
    expect(container.querySelectorAll('[data-cloud-headline-glow]')).toHaveLength(2);
  });
  it('保留原始中心呼吸、双光晕和连线，仅替换花园背景', () => {
    const html = renderToStaticMarkup(
      <InterviewContextWordCloudPanel
        entity="resume"
        appearance="original-garden"
        structuredInfo={{ name: '周航', coreSkills: ['Java', 'Redis', 'Go'] }}
      />
    );
    const container = document.createElement('div');
    container.innerHTML = html;
    expect(container.querySelectorAll('.ui-centered-field')).toHaveLength(3);
    expect(container.querySelector('[data-cloud-headline]')?.className).toContain('word-cloud-headline-pulse');
    expect(container.querySelector('[data-cloud-headline]')?.getAttribute('style')).toContain('56px');
    expect(container.querySelectorAll('[data-cloud-headline-glow]')).toHaveLength(2);
    const background = container.querySelector('[data-cloud-background]');
    expect(background?.className).toContain('z-0');
    expect(background?.querySelectorAll('[data-cloud-headline-glow]')).toHaveLength(2);
    expect(container.querySelector('[data-cloud-headline-anchor] [data-cloud-headline-glow]')).toBeNull();
    expect(container.querySelector('[data-cloud-edge]')?.getAttribute('stroke-width')).toBe('1.5');
    expect(container.querySelector('[data-cloud-edge]')?.getAttribute('opacity')).toBe('0.5700000000000001');
  });
});
