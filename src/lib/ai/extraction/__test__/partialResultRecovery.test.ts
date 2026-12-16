import { describe, expect, it } from 'vitest';

import { recoverPartialExtractionResult } from '../partialResultRecovery';

/** 截断在最后一个项目对象字符串中间的简历响应，模拟现场 3291 字符响应。 */
const TRUNCATED_RESUME_RESPONSE = `{
  "extractedInfo": {
    "name": "林星遥",
    "coreSkills": ["C++", "React", "Electron"],
    "education": [{
      "school": "四川大学",
      "degree": "本科",
      "graduationYear": "2016-07"
    }],
    "projectExperience": [
      {
        "projectName": "已完成项目",
        "projectDescription": "已经完整输出的项目描述",
        "projectTechnologies": ["C++", "Qt"]
      },
      {
        "projectName": "正在输出项目",
        "projectDescription": "输出在这里中断`;

describe('recoverPartialExtractionResult', () => {
  it('只保留已完成的字段和嵌套数组项', () => {
    const result = recoverPartialExtractionResult(
      TRUNCATED_RESUME_RESPONSE,
      'resume'
    );

    expect(result?.payload).toEqual({
      extractedInfo: {
        name: '林星遥',
        coreSkills: ['C++', 'React', 'Electron'],
        education: [
          {
            school: '四川大学',
            degree: '本科',
            graduationYear: '2016-07',
          },
        ],
        projectExperience: [
          {
            projectName: '已完成项目',
            projectDescription: '已经完整输出的项目描述',
            projectTechnologies: ['C++', 'Qt'],
          },
        ],
      },
    });
    expect(result?.partial).toBe(true);
    expect(result?.discardedPaths).toContain(
      'extractedInfo.projectExperience[1]'
    );
  });

  it('没有任何完整字段时返回空结果', () => {
    const result = recoverPartialExtractionResult(
      '{"extractedInfo":{"projectExperience":[{"projectName":"未完成',
      'resume'
    );

    expect(result).toBeNull();
  });

  it('不把未完成嵌套字段提升到根对象', () => {
    const result = recoverPartialExtractionResult(
      '{"extractedInfo":{"projectExperience":[{"projectName":"已完成"},{"projectName":"中断',
      'resume'
    );

    expect(result?.payload).toEqual({
      extractedInfo: {
        projectExperience: [{ projectName: '已完成' }],
      },
    });
    expect(result?.payload).not.toHaveProperty('projectName');
  });
});
