import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type { AiMessage, AiOutputJsonSchema } from '../types';

/** 把任务唯一 JSON Schema 渲染为 Provider 无关的弱模型输出说明。 */
export const renderJsonSchemaInstruction = (
  /** 当前任务声明的完整 JSON Schema。 */
  outputJsonSchema: AiOutputJsonSchema
): string =>
  [
    '仅返回一个 JSON 对象，不要输出 Markdown、代码围栏或额外解释。',
    '返回对象必须遵循以下 JSON Schema；无法生成某个可选字段时可省略，不要虚构内容：',
    JSON.stringify(outputJsonSchema),
  ].join('\n');

/** 为不支持原生 JSON Schema 的模式统一注入同一份 Prompt 约束。 */
export const prepareStructuredOutputMessages = (input: {
  /** Provider 请求即将发送的消息。 */
  messages: readonly AiMessage[];
  /** 当前任务声明的完整 JSON Schema。 */
  outputJsonSchema?: AiOutputJsonSchema;
  /** 能力协商后实际采用的结构化输出等级。 */
  structuredOutput: AiStructuredOutputLevel;
}): AiMessage[] => {
  const messages = input.messages.map(message => ({ ...message }));
  if (!input.outputJsonSchema || input.structuredOutput === 'json_schema') {
    return messages;
  }
  const instruction = renderJsonSchemaInstruction(input.outputJsonSchema);
  const systemIndex = messages.findIndex(message => message.role === 'system');
  if (systemIndex >= 0) {
    const systemMessage = messages[systemIndex];
    messages[systemIndex] = {
      ...systemMessage,
      content: `${systemMessage.content}\n\n${instruction}`,
    };
    return messages;
  }
  return [{ role: 'system', content: instruction }, ...messages];
};
