
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';

describe('AnswerArea DisplayModel runtime rendering', () => {
  afterEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.doUnmock('renderer/domain/display/adapters/mapAiAnswerToDisplayModel');
  });

  it(
    'renders generated answer content from mapAiAnswerToDisplayModel output',
    async () => {
      const displayModel: DisplayModel = {
      theme: 'neutral',
      sections: [
        {
          key: 'summary',
          title: '回答摘要',
          fields: [
            {
              key: 'summary',
              label: '摘要',
              kind: 'text',
              value: 'Mapped summary from display model.',
              textVariant: 'subtitle',
            },
          ],
        },
        {
          key: 'keyPoints',
          title: '关键要点',
          fields: [
            {
              key: 'keyPoints',
              label: '要点',
              kind: 'list',
              value: [
                'Mapped key point 1',
                'Mapped key point 2',
                'Mapped key point 3',
                'Mapped key point 4',
              ],
              collapsibleThreshold: 3,
            },
          ],
        },
        {
          key: 'explanation',
          title: '详细说明',
          fields: [
            {
              key: 'explanation',
              label: '说明',
              kind: 'text',
              value: 'Mapped explanation body.',
              textVariant: 'body',
            },
          ],
        },
        {
          key: 'reasoning',
          title: '推理过程',
          fields: [
            {
              key: 'reasoning',
              label: '思路',
              kind: 'text',
              value: 'Mapped reasoning body.',
              textVariant: 'body',
            },
          ],
        },
      ],
    };
    const mapAiAnswerToDisplayModel = vi.fn(() => displayModel);

    vi.doMock('renderer/domain/display/adapters/mapAiAnswerToDisplayModel', () => ({
      mapAiAnswerToDisplayModel,
    }));

    const { AnswerArea } = await import('renderer/features/interview/ui');
    const html = renderToString(
      <AnswerArea
        aiStatus="completed"
        answer={{
          summary: 'Raw summary should not be rendered.',
          keyPoints: ['Raw key point should not be rendered.'],
          explanation: 'Raw explanation should not be rendered.',
          reasoning: 'Raw reasoning should not be rendered.',
          finalTokenUsage: {
            input: 100,
            output: 40,
          },
          provider: {
            id: 'aliyun',
            displayName: '阿里云',
          },
        }}
      />
    );

    expect(mapAiAnswerToDisplayModel).toHaveBeenCalledWith({
      summary: 'Raw summary should not be rendered.',
      keyPoints: ['Raw key point should not be rendered.'],
      explanation: 'Raw explanation should not be rendered.',
      reasoning: 'Raw reasoning should not be rendered.',
      usage: {
        unit: 'token',
        inputQuantity: 100,
        outputQuantity: 40,
      },
      provider: {
        id: 'aliyun',
        displayName: '阿里云',
      },
    });
    expect(html).toContain('Mapped summary from display model.');
    expect(html).toContain('Mapped key point 1');
    expect(html).toContain('Mapped key point 3');
    expect(html).not.toContain('Mapped key point 4');
    expect(html).toContain('Mapped explanation body.');
    expect(html).toContain('data-primitive-markdown="true"');
      expect(html).not.toContain('Raw summary should not be rendered.');
      expect(html).not.toContain('Raw key point should not be rendered.');
    },
    30_000
  );
});
