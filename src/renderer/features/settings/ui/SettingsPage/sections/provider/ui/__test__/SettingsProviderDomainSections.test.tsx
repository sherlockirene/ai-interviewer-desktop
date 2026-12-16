import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { buildProviderDomainSections } from '../SettingsProviderDomainSections';

describe('buildProviderDomainSections', () => {
  it('声明驱动两张 OCR 卡片并透传公共展示样式', () => {
    /** 中文：最小展示快照模拟 OCR Selection 已清空，其余域不参与此断言。 */
    const input = {
      text: {
        sections: {
          text: { title: 'AI', empty: 'empty' },
          embedding: { title: 'Embedding', empty: 'empty' },
          stt: { title: 'STT', empty: 'empty' },
          ocr: { title: 'OCR', empty: 'empty' },
        },
      },
      textAvailableProviders: [],
      embeddingAvailableProviders: [],
      sttAvailableProviders: [],
      activeOcrProvider: null,
      availableCardBase: 'card-base',
      availableCardSelected: 'card-selected',
    } as unknown as Parameters<typeof buildProviderDomainSections>[0];

    const sections=buildProviderDomainSections(input);
    expect(sections.find(section=>section.id==='ocr')?.count).toBe(2);
    const card = sections
      .find(section => section.id === 'ocr')
      ?.renderProviders()?.[0] as ReactElement<{ availableCardBase: string }>;

    expect(card.props.availableCardBase).toBe('card-base');
  });
});
