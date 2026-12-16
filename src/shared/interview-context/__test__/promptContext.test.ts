// 上下文 Prompt 回退规则的行为测试。

import { describe, expect, it } from 'vitest';

import { buildInterviewPromptContext } from '../promptContext';

describe('buildInterviewPromptContext', () => {
  it('没有结构数据时忽略持久化的内部 contextPrompt 并回退到限长原文', () => {
    const rawText = '简历原文'.repeat(3_000);
    const promptContext = buildInterviewPromptContext(
      {
        /** 原始简历文本，用于没有结构数据时的安全回退。 */
        rawText,
        /** 历史数据中可能残留的模型内部上下文。 */
        contextPrompt: '模型内部上下文，不应直接注入',
      },
      undefined
    );

    expect(promptContext).toBe(
      `候选人简历原文：\n${rawText.slice(0, 8_000)}`
    );
    expect(promptContext).not.toContain('模型内部上下文');
  });

  it('有结构数据时根据结构字段本地重建上下文而不是复用旧 Prompt', () => {
    const promptContext = buildInterviewPromptContext(
      {
        /** 原始文本只用于确认结构数据优先级。 */
        rawText: '旧简历原文',
        /** 已清洗的结构化简历字段。 */
        extractedInfo: {
          name: '张三',
          coreSkills: ['TypeScript'],
        },
        /** 旧版本可能由模型生成，不能作为本地结果来源。 */
        contextPrompt: '旧模型上下文',
      },
      undefined
    );

    expect(promptContext).toContain('候选人上下文');
    expect(promptContext).toContain('张三');
    expect(promptContext).toContain('TypeScript');
    expect(promptContext).not.toContain('旧模型上下文');
    expect(promptContext).not.toContain('旧简历原文');
  });

  it('有结构数据但缺少 contextPrompt 时仍能本地生成上下文', () => {
    const promptContext = buildInterviewPromptContext(
      undefined,
      {
        /** 结构存在但缺少历史 Prompt 的旧会话数据。 */
        rawText: '旧岗位原文',
        /** 岗位结构字段应直接成为后续请求上下文。 */
        extractedInfo: {
          position: '后端工程师',
          company: '示例公司',
        },
      }
    );

    expect(promptContext).toContain('岗位上下文');
    expect(promptContext).toContain('后端工程师');
    expect(promptContext).toContain('示例公司');
    expect(promptContext).not.toContain('旧岗位原文');
  });
});
