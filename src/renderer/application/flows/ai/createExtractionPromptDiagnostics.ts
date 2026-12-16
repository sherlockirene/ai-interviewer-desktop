// AI extraction 调试共用的 Prompt 版本、长度和哈希诊断。

import type { AiQuestionInput } from 'lib/ai/types';
import { aiContextBudgetTools } from 'lib/ai/context/aiContextBudget';
import type { AiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import type { AiTaskPromptDiagnostics } from 'lib/debug/aiTaskDebug';
import { sha256 } from 'renderer/shared/utils/sha256';

/** Prompt 安全诊断生成参数。 */
export interface CreateAiTaskPromptDiagnosticsInput {
  /** 当前 extraction 任务类型。 */
  taskType: AiTaskPromptDiagnostics['taskType'];
  /** 已组装完成、即将发送给共享 AI 编排器的请求。 */
  prepared: AiQuestionInput;
  /** 当前任务稳定的 Prompt 契约版本。 */
  promptContractVersion?: string;
  /** 公共策略解析器返回的最终策略与安全诊断。 */
  executionPolicy?: AiTaskExecutionPolicy;
}

/** 仅拼接会实际占用文本上下文的字段，排除图片二进制和请求元数据。 */
const serializePreparedText = (prepared: AiQuestionInput): string =>
  [
    prepared.systemPrompt,
    prepared.question,
    prepared.context,
    prepared.interviewContext,
    ...(prepared.messages?.map(message => message.content) ?? []),
    ...(prepared.inputEvidence
      ?.filter(evidence => evidence.kind === 'file_text')
      .map(evidence => evidence.text) ?? []),
  ]
    .filter((value): value is string => typeof value === 'string')
    .join('\n');

/** 生成不包含 Prompt 正文的版本、长度和 SHA-256 诊断。 */
export const createAiTaskPromptDiagnostics = async (
  input: CreateAiTaskPromptDiagnosticsInput
): Promise<AiTaskPromptDiagnostics> => {
  const systemPrompt = input.prepared.systemPrompt ?? '';
  const systemPromptPresent = systemPrompt.trim().length > 0;
  // 完整请求准备阶段已计入消息与 Schema；诊断复用最终预算，不重复估算。
  const finalResourcePolicy =
    input.prepared.resourcePolicy ?? input.executionPolicy?.resourcePolicy;
  return {
    taskType: input.taskType,
    ...(input.promptContractVersion
      ? { promptContractVersion: input.promptContractVersion }
      : {}),
    systemPromptPresent,
    systemPromptLength: systemPrompt.length,
    ...(systemPromptPresent
      ? { systemPromptHash: await sha256(systemPrompt) }
      : {}),
    ...(input.executionPolicy
      ? {
          resourcePolicy: {
            ...(input.executionPolicy.diagnostics.configuredOverride
              ? {
                  configured: {
                    ...input.executionPolicy.diagnostics.configuredOverride,
                  },
                }
              : {}),
            final: { ...finalResourcePolicy },
            estimatedInputTokens:
              finalResourcePolicy?.estimatedInputTokens ??
              aiContextBudgetTools.estimateTokens(
                serializePreparedText(input.prepared)
              ),
            source: input.executionPolicy.diagnostics.source,
            modelCapabilityKnown:
              input.executionPolicy.diagnostics.modelCapabilityKnown,
            clamped: input.executionPolicy.diagnostics.clamped,
            runtimeContextWindowConfigurable:
              input.executionPolicy.diagnostics
                .runtimeContextWindowConfigurable,
            ...(input.executionPolicy.diagnostics.reason
              ? { reason: input.executionPolicy.diagnostics.reason }
              : {}),
          },
        }
      : {}),
  };
};
