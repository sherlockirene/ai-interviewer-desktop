import { describe, expect, it } from 'vitest';

import { interpretInterviewerSessionReviewResult } from '../resultInterpreters/interpretInterviewerReviewResult';
import { interpretStructuredAnswerResult } from '../resultInterpreters/interpretStructuredAnswerResult';
import { interpretJobExtractionResult } from '../resultInterpreters/interpretJobExtractionResult';
import { interpretResumeExtractionResult } from '../resultInterpreters/interpretResumeExtractionResult';

describe('resultInterpreters', () => {
  it('在业务解释器中保留问答结构校验', () => {
    expect(() =>
      interpretStructuredAnswerResult({
        summary: '',
        keyPoints: ['点1'],
        explanation: '说明',
      })
    ).toThrow('AI provider returned empty summary.');
  });

  it('不接受没有有效信号的面试官整轮评价', () => {
    expect(() => interpretInterviewerSessionReviewResult({})).toThrow(
      'invalid_interviewer_session_review'
    );
  });

  it('从统一 rawText 解析简历结果', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: { name: '张三', skills: ['C++', 'Node.js'] },
        generatedTitle: '候选人简历',
        compactSummary: '',
        contextPrompt: '模型返回的自由文本',
      }),
    });

    expect(result.extractedInfo).toEqual({
      name: '张三',
      coreSkills: ['C++', 'Node.js'],
    });
    expect(result.generatedTitle).toBe('候选人简历');
    expect(result.compactSummary).toBe('候选人张三');
    expect(result.quality).toMatchObject({
      contractVersion: 'resume-context-quality-v1',
      state: 'partial',
    });
  });

  it('递归删除简历中的无效嵌套内容并保留有效部分', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: {
          name: ' 张三 ',
          coreSkills: ['', 'React', '  '],
          workExperience: [
            { company: '', position: '  ' },
            { company: '飞天科技', position: '', achievements: [''] },
          ],
          experimentalInsight: ' 沟通清晰 ',
        },
        generatedTitle: '候选人简历',
        compactSummary: '',
        contextPrompt: '',
      }),
    });

    expect(result.extractedInfo).toEqual({
      name: '张三',
      coreSkills: ['React'],
      workExperience: [{ company: '飞天科技' }],
      experimentalInsight: '沟通清晰',
    });
    expect(result.quality?.state).toBe('partial');
    expect(result.quality?.extensionPaths).toContain('experimentalInsight');
    expect(result.qualityDiagnostics?.rejectedPaths).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ reason: 'empty_string' }),
        expect.objectContaining({ reason: 'empty_object' }),
      ])
    );
  });

  it('只有扩展字段时仍返回核心零分的部分结果', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: { experimentalInsight: '适合远程协作' },
        generatedTitle: '',
        compactSummary: '',
        contextPrompt: '',
      }),
    });

    expect(result.extractedInfo).toEqual({
      experimentalInsight: '适合远程协作',
    });
    expect(result.quality).toMatchObject({
      state: 'partial',
      corePercentage: 0,
      extensionPaths: ['experimentalInsight'],
    });
  });

  it('只有有效摘要时返回核心零分的部分结果', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: {},
        generatedTitle: '候选人简历',
        compactSummary: '具有平台工程经验',
        contextPrompt: '',
      }),
    });

    expect(result.extractedInfo).toEqual({});
    expect(result.quality).toMatchObject({
      state: 'partial',
      corePercentage: 0,
    });
    expect(result.qualityDiagnostics?.acceptedPaths).toContain(
      'compactSummary'
    );
  });

  it('接受没有 extractedInfo 包装但具有有效摘要的结果', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        generatedTitle: '候选人简历',
        compactSummary: '候选人具备平台工程经验',
        contextPrompt: '',
      }),
    });

    expect(result).toMatchObject({
      extractedInfo: {},
      compactSummary: '候选人具备平台工程经验',
      quality: { state: 'partial', corePercentage: 0 },
    });
  });

  it('过滤明确占位字段并在质量诊断中记录拒绝原因', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: {
          name: '未知',
          skills: ['N/A', 'React'],
        },
        generatedTitle: '候选人简历',
        compactSummary: '未提供',
        contextPrompt: '',
      }),
    });

    expect(result.extractedInfo).toEqual({ coreSkills: ['React'] });
    expect(result.compactSummary).toBe('');
    expect(result.qualityDiagnostics?.rejectedPaths).toEqual(
      expect.arrayContaining([
        { path: 'name', reason: 'placeholder' },
        { path: 'coreSkills[0]', reason: 'placeholder' },
        { path: 'compactSummary', reason: 'placeholder' },
      ])
    );
  });

  it('只有内部 contextPrompt 时仍视为语义空结果', () => {
    expect(() =>
      interpretResumeExtractionResult({
        rawText: JSON.stringify({
          extractedInfo: {},
          generatedTitle: '候选人简历',
          compactSummary: '',
          contextPrompt: '候选人内部上下文',
        }),
      })
    ).toThrowError(
      expect.objectContaining({
        reason: 'empty_extraction_result',
        aiTaskPhase: 'task_interpret',
        quality: expect.objectContaining({
          state: 'empty',
          corePercentage: 0,
        }),
        qualityDiagnostics: expect.objectContaining({
          acceptedPaths: [],
          extensionPaths: [],
        }),
      })
    );
  });

  it('从清洗后的简历字段本地生成 contextPrompt', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        name: '李四',
        generatedTitle: '李四简历',
        compactSummary: '候选人李四',
        contextPrompt: '上下文',
      }),
    });

    expect(result.extractedInfo).toEqual({ name: '李四' });
    expect(result.generatedTitle).toBe('李四简历');
    expect(result.compactSummary).toBe('候选人李四');
    expect(result.contextPrompt).toBe('候选人上下文\n- 姓名: 李四');
    expect(result.contextPrompt).not.toContain('模型返回的自由文本');
  });

  it('从统一 rawText 解析岗位结果', () => {
    const result = interpretJobExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: {
          company: '飞天科技股份有限公司',
          position: '工业软件工程师',
        },
        generatedTitle: '工业软件工程师@飞天科技股份有限公司',
        compactSummary: '',
        contextPrompt: '模型返回的自由文本',
      }),
    });

    expect(result.extractedInfo).toEqual({
      company: '飞天科技股份有限公司',
      position: '工业软件工程师',
    });
    expect(result.compactSummary).toBe(
      '飞天科技股份有限公司招聘工业软件工程师'
    );
    expect(result.contextPrompt).toContain('岗位上下文');
    expect(result.contextPrompt).toContain('职位名称: 工业软件工程师');
    expect(result.contextPrompt).not.toContain('模型返回的自由文本');
    expect(result.quality).toMatchObject({
      contractVersion: 'job-context-quality-v1',
      state: 'partial',
    });
  });

  it('语义为空的上下文结果标记为业务解释失败', () => {
    expect(() =>
      interpretResumeExtractionResult({
        rawText: JSON.stringify({
          extractedInfo: {},
          generatedTitle: '候选人简历',
          compactSummary: '',
          contextPrompt: '',
        }),
      })
    ).toThrowError(
      expect.objectContaining({
        code: 'invalid_ai_result',
        reason: 'empty_extraction_result',
        aiTaskPhase: 'task_interpret',
      })
    );
  });

  it('结构化结果解析失败时抛出当前任务的 Schema 错误', () => {
    expect(() =>
      interpretJobExtractionResult({ rawText: '{invalid' })
    ).toThrowError(
      expect.objectContaining({
        code: 'invalid_ai_result',
        reason: 'invalid_extraction_payload',
        aiTaskPhase: 'task_schema',
      })
    );
  });

  it('简历任务将任意包装中的 QA 结果判定为语义空结果', () => {
    expect(() =>
      interpretResumeExtractionResult({
        rawText: JSON.stringify({
          answer: {
            summary: '候选人总结',
            keyPoints: ['React'],
            explanation: '说明',
          },
        }),
      })
    ).toThrowError(
      expect.objectContaining({
        code: 'invalid_ai_result',
        reason: 'empty_extraction_result',
        aiTaskPhase: 'task_interpret',
        quality: expect.objectContaining({
          state: 'empty',
          corePercentage: 0,
        }),
      })
    );
  });

  it('保留 extractedInfo 中合法的 summary 字段', () => {
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: { summary: '具备平台工程经验' },
        generatedTitle: '候选人简历',
        compactSummary: '',
      }),
    });

    expect(result.extractedInfo).toEqual({ summary: '具备平台工程经验' });
    expect(result.quality).toMatchObject({
      state: 'partial',
      corePercentage: 0,
    });
  });

  it('把字符串形式的核心优势计入能力证据', () => {
    // 关键测试输入：模型把数组字段 strengths 返回成了单个有效字符串。
    const result = interpretResumeExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: {
          coreSkills: ['C++'],
          strengths: '具备复杂系统性能优化经验',
        },
        generatedTitle: '候选人简历',
        compactSummary: '',
      }),
    });
    const quality = result.quality;
    expect(quality).toBeDefined();
    if (!quality) {
      throw new Error('expected resume quality diagnostics');
    }

    expect(quality.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'capabilities',
          percentage: 100,
          satisfiedRequirementIds: ['skills', 'capability_evidence'],
          missingRequirementIds: [],
        }),
      ])
    );
  });

  it('过滤岗位结果中的不明确占位值', () => {
    // 关键测试输入：不明确不是可供用户消费的岗位字段内容。
    const result = interpretJobExtractionResult({
      rawText: JSON.stringify({
        extractedInfo: {
          position: '后端工程师',
          company: '某科技公司',
          companySize: '不明确',
        },
        generatedTitle: '某科技公司招聘后端工程师',
        compactSummary: '',
      }),
    });
    const qualityDiagnostics = result.qualityDiagnostics;
    expect(qualityDiagnostics).toBeDefined();
    if (!qualityDiagnostics) {
      throw new Error('expected job quality diagnostics');
    }

    expect(result.extractedInfo).toEqual({
      position: '后端工程师',
      company: '某科技公司',
    });
    expect(qualityDiagnostics.rejectedPaths).toContainEqual({
      path: 'companySize',
      reason: 'placeholder',
    });
  });

  it('岗位任务拒绝简历专用包装', () => {
    expect(() =>
      interpretJobExtractionResult({
        rawText: JSON.stringify({ resume: { name: '张三' } }),
      })
    ).toThrowError(
      expect.objectContaining({
        code: 'invalid_ai_result',
        aiTaskPhase: 'task_schema',
      })
    );
  });
});
