import { describe, expect, it } from 'vitest';

import { composeRawExtractionRequest } from '../requestComposers/composeRawExtractionRequest';
import { composeStructuredAnswerRequest } from '../requestComposers/composeStructuredAnswerRequest';

describe('requestComposers', () => {
  describe('composeStructuredAnswerRequest', () => {
    it('builds cache-friendly structured-answer messages', () => {
      const result = composeStructuredAnswerRequest({
        input: {
          question: '介绍一下你自己',
          context: '候选人背景',
          interviewContext: '候选人：张三',
        },
        systemPrompt: 'You are an interview assistant.',
      });

      expect(result.renderedPrompt).toContain(
        'You are an interview assistant.'
      );
      expect(result.renderedPrompt).toContain('Respond with a JSON object containing:');
      expect(result.normalizedMessages).toEqual([
        {
          role: 'system',
          content: expect.stringContaining(
            'You are an interview assistant.'
          ),
        },
        {
          role: 'user',
          content: expect.stringContaining('介绍一下你自己'),
        },
      ]);
      expect(result.normalizedMessages[0].content).toContain('Respond with a JSON object containing:');
      expect(result.normalizedMessages[0].content).toContain(
        '--- Interview Context ---'
      );
      expect(result.normalizedMessages[1].content).toContain('候选人背景');
    });

    it('keeps legacy rendered prompt layout without separate policy module', () => {
      const result = composeStructuredAnswerRequest({
        input: {
          question: '你是什么模型',
          context: '上下文A',
        },
        systemPrompt: 'Custom system guidance.',
      });

      expect(result.renderedPrompt).toBe(
        [
          'Custom system guidance.',
          '',
          'Context:',
          '上下文A',
          '',
          '你是什么模型',
          '',
          'Respond with a JSON object containing:',
          '- "summary": one concise sentence',
          '- "keyPoints": array of 3-5 bullet point strings',
          '- "explanation": string explaining the reasoning, trade-offs, and applicable boundaries in natural language. Do not merely repeat summary/keyPoints.',
          'Include all three fields with meaningful content.',
          'Only when relevant to the question, include copy-pastable code / formulas / commands / config in explanation. Markdown code fences are allowed; do not invent code for non-code questions.',
          'Language: Chinese only (except code keywords).',
          'MUST 使用中文回答！',
        ].join('\n')
      );
    });

    it('adds image evidence to a fallback user message when override has no user', () => {
      const result = composeStructuredAnswerRequest({
        input: {
          question: '请基于截图回答问题。',
          inputEvidence: [
            {
              kind: 'image',
              mime: 'image/png',
              source: 'screenshot',
              imageRef: 'app://screenshots/session-1/shot-1.png',
            },
          ],
        },
        systemPrompt: 'You are an interview assistant.',
        messagesOverride: [
          { role: 'system', content: 'override-system' },
          { role: 'assistant', content: 'no user in override' },
        ],
      });

      expect(result.normalizedMessages[result.normalizedMessages.length - 1]).toEqual({
        role: 'user',
        content: '请基于截图回答问题。',
        images: ['app://screenshots/session-1/shot-1.png'],
      });
    });
  });

  describe('composeRawExtractionRequest', () => {
    it('does not inject structured-answer format requirements', () => {
      const result = composeRawExtractionRequest({
        input: {
          question: 'Extracted information (JSON only):',
          context: 'Resume text:\n---\n张三\n---',
          interviewContext: '不应进入提取请求',
        },
        systemPrompt: '',
      });

      expect(result.renderedPrompt).toContain('Resume text:');
      expect(result.renderedPrompt).not.toContain('Respond with a JSON object containing:');
      expect(result.normalizedMessages).toEqual([
        {
          role: 'user',
          content: expect.stringContaining('Extracted information'),
        },
      ]);
      expect(result.normalizedMessages[0].content).not.toContain(
        'Respond with a JSON object containing:'
      );
      expect(result.normalizedMessages[0].content).not.toContain(
        'Interview Context'
      );
      expect(result.normalizedMessages[0].content).toContain('Resume text:');
    });

    it('injects image evidence into raw extraction user message', () => {
      const result = composeRawExtractionRequest({
        input: {
          question: '提取截图信息',
          inputEvidence: [
            {
              kind: 'image',
              mime: 'image/png',
              source: 'screenshot',
              imageRef: 'app://screenshots/session-2/shot-2.png',
            },
          ],
        },
        systemPrompt: '',
      });

      expect(result.normalizedMessages).toEqual([
        {
          role: 'user',
          content: '提取截图信息',
          images: ['app://screenshots/session-2/shot-2.png'],
        },
      ]);
    });
  });
});
