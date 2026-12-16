import { describe, expect, it } from 'vitest';

import {
  prepareStructuredOutputMessages,
  renderJsonSchemaInstruction,
} from '../renderJsonSchemaInstruction';

const schema = {
  type: 'object',
  required: ['summary'],
  properties: { summary: { type: 'string' } },
};

describe('renderJsonSchemaInstruction', () => {
  it('renders one provider-neutral JSON-only instruction', () => {
    const instruction = renderJsonSchemaInstruction(schema);

    expect(instruction).toContain('仅返回一个 JSON 对象');
    expect(instruction).toContain('"required":["summary"]');
  });

  it('injects the shared instruction only for non-schema native modes', () => {
    const messages = [{ role: 'user' as const, content: '生成结果' }];

    const jsonObjectMessages = prepareStructuredOutputMessages({
      messages,
      outputJsonSchema: schema,
      structuredOutput: 'json_object',
    });
    const promptOnlyMessages = prepareStructuredOutputMessages({
      messages,
      outputJsonSchema: schema,
      structuredOutput: 'prompt_only',
    });
    const schemaMessages = prepareStructuredOutputMessages({
      messages,
      outputJsonSchema: schema,
      structuredOutput: 'json_schema',
    });

    expect(jsonObjectMessages[0]?.role).toBe('system');
    expect(promptOnlyMessages[0]?.content).toContain('仅返回一个 JSON 对象');
    expect(schemaMessages).toEqual(messages);
    expect(messages).toEqual([{ role: 'user', content: '生成结果' }]);
  });
});
