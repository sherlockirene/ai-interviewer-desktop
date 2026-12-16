// Raw-result request composer for extraction tasks.

import type { AiMessage } from '../types';
import type {
  ComposeAiRequestInput,
  ComposedAiRequest,
} from './requestComposerTypes';
import { extractImagePathsFromInput } from './extractImagePaths';

const buildRawUserPrompt = (input: ComposeAiRequestInput['input']) => {
  const blocks: string[] = [];

  if (input.context?.trim()) {
    blocks.push(`Context:\n${input.context.trim()}`);
  }

  blocks.push(input.question);

  return blocks.join('\n\n');
};

const buildRawResultPrompt = (input: ComposeAiRequestInput): string => {
  const blocks: string[] = [];
  if (input.systemPrompt.trim()) {
    blocks.push(input.systemPrompt.trim());
  }
  if (input.input.context?.trim()) {
    blocks.push(`Context:\n${input.input.context.trim()}`);
  }
  blocks.push(input.input.question.trim());
  if (input.input.taskInstructions?.trim()) {
    blocks.push(input.input.taskInstructions.trim());
  }
  return blocks.join('\n\n');
};

const buildRawSystemPrompt = (input: ComposeAiRequestInput): string =>
  [input.systemPrompt.trim(), input.input.taskInstructions?.trim()]
    .filter((block): block is string => Boolean(block))
    .join('\n\n');

/**
 * 为显式消息覆盖追加任务级输出指令；覆盖消息自己的 system 内容优先。
 */
const appendTaskInstructions = (
  /** 覆盖消息原有的 system 正文。 */
  systemContent: string,
  /** 当前 TaskSpec 声明的输出指令。 */
  taskInstructions?: string
): string =>
  [systemContent.trim(), taskInstructions?.trim()]
    .filter((block): block is string => Boolean(block))
    .join('\n\n');

const composeOverrideMessages = (input: ComposeAiRequestInput): AiMessage[] => {
  const overrideMessages = input.messagesOverride;
  const systemPrompt = buildRawSystemPrompt(input);
  const imagePaths = extractImagePathsFromInput(input.input);

  if (overrideMessages && overrideMessages.length > 0) {
    const messages = [...overrideMessages];
    const lastUserMessageIndex = messages.reduce((acc, msg, idx) =>
      msg.role === 'user' ? idx : acc, -1
    );
    if (lastUserMessageIndex >= 0 && imagePaths.length > 0) {
      messages[lastUserMessageIndex] = {
        ...messages[lastUserMessageIndex],
        images: imagePaths,
      };
    } else if (lastUserMessageIndex < 0 && imagePaths.length > 0) {
      messages.push({
        role: 'user',
        content: buildRawUserPrompt(input.input),
        images: imagePaths,
      });
    }

    if (!systemPrompt) {
      return messages;
    }

    const systemIndex = messages.findIndex(
      message => message.role === 'system'
    );
    if (systemIndex >= 0) {
      return messages.map((message, index) =>
        index === systemIndex
          ? {
              ...message,
              content: appendTaskInstructions(
                message.content,
                input.input.taskInstructions
              ),
            }
          : message
      );
    }

    return [{ role: 'system', content: systemPrompt }, ...messages];
  }

  const messages: AiMessage[] = [];
  if (systemPrompt) {
    messages.push({
      role: 'system',
      content: systemPrompt,
    });
  }
  const userMessage: AiMessage = {
    role: 'user',
    content: buildRawUserPrompt(input.input),
  };
  if (imagePaths.length > 0) {
    userMessage.images = imagePaths;
  }
  messages.push(userMessage);
  return messages;
};

/**
 * Composes extraction requests that must bypass structured-answer formatting.
 */
export const composeRawExtractionRequest = (
  input: ComposeAiRequestInput
): ComposedAiRequest => ({
  renderedPrompt: buildRawResultPrompt(input),
  normalizedMessages: composeOverrideMessages(input),
});
