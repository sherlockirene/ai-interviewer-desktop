// Structured-answer request composer for interview-style question answering.

import { createAppLogger } from '../../logger';
import type { AiMessage } from '../types';
import { extractImagePathsFromInput } from './extractImagePaths';
import type {
  ComposeAiRequestInput,
  ComposedAiRequest,
} from './requestComposerTypes';
import { STRUCTURED_ANSWER_FORMAT_REQUIREMENTS } from './structuredAnswerFormatRequirements';

const composerLogger = createAppLogger('main');

// 保留旧模块的导出位置，兼容仍在请求组装层使用该常量的调用方。
export { STRUCTURED_ANSWER_FORMAT_REQUIREMENTS } from './structuredAnswerFormatRequirements';

const buildStructuredSystemPrompt = (
  systemPrompt: string,
  interviewContext?: string
): string => {
  const blocks: string[] = [
    systemPrompt,
    STRUCTURED_ANSWER_FORMAT_REQUIREMENTS,
  ];

  if (interviewContext?.trim()) {
    blocks.push(`--- Interview Context ---\n${interviewContext.trim()}`);
  }

  return blocks.join('\n\n');
};

const buildStructuredUserPrompt = (
  input: ComposeAiRequestInput['input']
): string => {
  const blocks: string[] = [];

  if (input.context?.trim()) {
    blocks.push(`Context:\n${input.context.trim()}`);
  }

  blocks.push(input.question);

  return blocks.join('\n\n');
};

const buildStructuredAnswerPrompt = (
  input: ComposeAiRequestInput['input'],
  systemPrompt: string
): string => {
  const blocks: string[] = [systemPrompt];

  if (input.context) {
    blocks.push(`Context:\n${input.context}`);
  }

  blocks.push(input.question);
  blocks.push(STRUCTURED_ANSWER_FORMAT_REQUIREMENTS);

  return blocks.join('\n\n');
};

const buildOverrideSystemMessage = (
  content: string,
  interviewContext?: string
) => buildStructuredSystemPrompt(content, interviewContext);

const composeOverrideMessages = (input: ComposeAiRequestInput): AiMessage[] => {
  const overrideMessages = input.messagesOverride;
  const imagePaths = extractImagePathsFromInput(input.input);

  composerLogger.debug('ai.compose.messages', {
    hasInputEvidence: !!input.input.inputEvidence,
    inputEvidenceCount: input.input.inputEvidence?.length ?? 0,
    imagePathsCount: imagePaths.length,
    imagePathsPreview: imagePaths.map(p => `${p.slice(0, 40)}...`),
    hasMessagesOverride: !!overrideMessages,
    overrideMessagesCount: overrideMessages?.length ?? 0,
  });

  if (!overrideMessages || overrideMessages.length === 0) {
    const userMessage: AiMessage = {
      role: 'user',
      content: buildStructuredUserPrompt(input.input),
    };
    if (imagePaths.length > 0) {
      userMessage.images = imagePaths;
    }
    return [
      {
        role: 'system',
        content: buildStructuredSystemPrompt(
          input.systemPrompt,
          input.input.interviewContext
        ),
      },
      userMessage,
    ];
  }

  // If there are messagesOverride, find the last user message and add images
  const messages = [...overrideMessages];
  const lastUserMessageIndex = messages.reduce(
    (acc, msg, idx) => (msg.role === 'user' ? idx : acc),
    -1
  );

  if (lastUserMessageIndex >= 0 && imagePaths.length > 0) {
    messages[lastUserMessageIndex] = {
      ...messages[lastUserMessageIndex],
      images: imagePaths,
    };
  } else if (lastUserMessageIndex < 0 && imagePaths.length > 0) {
    messages.push({
      role: 'user',
      content: buildStructuredUserPrompt(input.input),
      images: imagePaths,
    });
  }

  const systemIndex = messages.findIndex(message => message.role === 'system');

  if (systemIndex >= 0) {
    return messages.map((message, index) =>
      index === systemIndex
        ? {
            ...message,
            content: buildOverrideSystemMessage(
              message.content,
              input.input.interviewContext
            ),
          }
        : message
    );
  }

  return [
    {
      role: 'system',
      content: buildOverrideSystemMessage(
        input.systemPrompt,
        input.input.interviewContext
      ),
    },
    ...messages,
  ];
};

/**
 * Composes the cache-friendly structured-answer request shape.
 */
export const composeStructuredAnswerRequest = (
  input: ComposeAiRequestInput
): ComposedAiRequest => ({
  renderedPrompt: buildStructuredAnswerPrompt(input.input, input.systemPrompt),
  normalizedMessages: composeOverrideMessages(input),
});
