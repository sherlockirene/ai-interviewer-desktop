import { describe, expect, it } from 'vitest';
import { deriveCloudTokens } from '../deriveCloudTokens';
import type { ExtractedJobInfo, ExtractedResumeInfo } from 'shared/interview-context/types';

describe('deriveCloudTokens', () => {
  it('derives multi-source resume tokens from structured fields', () => {
    const info: ExtractedResumeInfo = {
      name: '张八条',
      currentPosition: '前端工程师',
      yearsOfExperience: '3-4年',
      coreSkills: ['TypeScript', 'React', 'Node.js'],
      highestDegree: '本科',
      education: ['武汉大学 计算机科学'],
      workExperience: ['工业软件开发工程师'],
      projectExperience: ['CAD模块重构'],
      strengths: ['跨团队协同'],
    };

    const tokens = deriveCloudTokens(info, 'resume');

    expect(tokens.length).toBeGreaterThan(8);
    expect(tokens.some(token => token.text === '张八条')).toBe(true);
    expect(tokens.some(token => token.source === 'basic')).toBe(true);
    expect(tokens.some(token => token.source === 'education')).toBe(true);
    expect(tokens.some(token => token.source === 'work')).toBe(true);
    expect(tokens.some(token => token.source === 'project')).toBe(true);
    expect(tokens.some(token => token.source === 'skill')).toBe(true);
  });

  it('deduplicates and keeps higher weight tokens', () => {
    const info: ExtractedResumeInfo = {
      name: '张八条',
      coreSkills: ['React', 'React', 'TypeScript'],
      projectExperience: ['React 平台重构'],
    };

    const tokens = deriveCloudTokens(info, 'resume');
    const react = tokens.filter(token => token.text === 'React');

    expect(react).toHaveLength(1);
    expect(react[0]?.weight).toBeGreaterThanOrEqual(2);
  });

  it('tracks structured source updates as single source of truth', () => {
    const before: ExtractedResumeInfo = {
      name: '张八条',
      coreSkills: ['React'],
    };
    const after: ExtractedResumeInfo = {
      name: '张八条',
      coreSkills: ['Rust'],
    };

    const beforeTokens = deriveCloudTokens(before, 'resume');
    const afterTokens = deriveCloudTokens(after, 'resume');

    expect(beforeTokens.some(token => token.text === 'React')).toBe(true);
    expect(afterTokens.some(token => token.text === 'React')).toBe(false);
    expect(afterTokens.some(token => token.text === 'Rust')).toBe(true);
  });

  it('derives job tokens from structured job fields', () => {
    const info: ExtractedJobInfo = {
      position: '工业软件开发工程师',
      company: '某工业平台公司',
      requiredSkills: ['C++', 'Qt', 'TypeScript'],
      degreeRequirement: '本科',
      mainResponsibilities: ['跨平台桌面端开发'],
      businessDomain: '工业方向',
      niceToHave: ['CAD模块重构经验'],
    };

    const tokens = deriveCloudTokens(info, 'job');

    expect(tokens.length).toBeGreaterThan(6);
    expect(tokens.some(token => token.text === '工业软件开发工程师')).toBe(true);
    expect(tokens.some(token => token.source === 'basic')).toBe(true);
    expect(tokens.some(token => token.source === 'education')).toBe(true);
    expect(tokens.some(token => token.source === 'work')).toBe(true);
    expect(tokens.some(token => token.source === 'project')).toBe(true);
    expect(tokens.some(token => token.source === 'skill')).toBe(true);
  });

  it('filters key-value noise tokens and keeps semantic values', () => {
    const info: ExtractedResumeInfo = {
      name: '张八条',
      projectExperience: [
        'projectName: 一代网银助手 projectRole: 软件工程师 183-3333-3333',
      ],
      workExperience: ['email@mail.com', 'workPosition: 软件工程师'],
    };

    const tokens = deriveCloudTokens(info, 'resume');
    const tokenTexts = new Set(tokens.map(token => token.text));

    expect(tokenTexts.has('projectName')).toBe(false);
    expect(tokenTexts.has('projectRole')).toBe(false);
    expect(tokenTexts.has('email@mail.com')).toBe(false);
    expect([...tokenTexts].some(text => text.includes(':'))).toBe(false);
    expect(tokenTexts.has('一代网银助手')).toBe(true);
    expect(tokenTexts.has('软件工程师')).toBe(true);
  });

  it('drops long sentence-like fragments and keeps concise keywords', () => {
    const info: ExtractedResumeInfo = {
      name: '张八条',
      summary:
        '负责近百家银行的网银助手开发并保障用户稳定使用各个网银渠道与客户端能力',
      strengths: ['跨团队协同', '工程化'],
    };

    const tokens = deriveCloudTokens(info, 'resume');
    const tokenTexts = new Set(tokens.map(token => token.text));

    expect(
      [...tokenTexts].some(text => text.includes('负责近百家银行'))
    ).toBe(false);
    expect(tokenTexts.has('跨团队协同')).toBe(true);
    expect(tokenTexts.has('工程化')).toBe(true);
  });

  it('filters punctuation symbols while keeping technical keywords', () => {
    const info: ExtractedResumeInfo = {
      name: '张八条',
      coreSkills: ['React，', '##工程化##', '***', 'C++', 'C#', 'Node.js'],
      strengths: ['「跨团队协同」'],
    };

    const tokens = deriveCloudTokens(info, 'resume');
    const tokenTexts = new Set(tokens.map(token => token.text));

    expect(tokenTexts.has('React，')).toBe(false);
    expect(tokenTexts.has('##工程化##')).toBe(false);
    expect(tokenTexts.has('***')).toBe(false);
    expect(tokenTexts.has('React')).toBe(true);
    expect(tokenTexts.has('工程化')).toBe(true);
    expect(tokenTexts.has('跨团队协同')).toBe(true);
    expect(tokenTexts.has('C++')).toBe(true);
    expect(tokenTexts.has('C#')).toBe(true);
    expect(tokenTexts.has('Node.js')).toBe(true);
  });

  it('trims trailing separators such as vertical bars', () => {
    const info: ExtractedResumeInfo = {
      name: '张八条',
      workExperience: ['软件工程师 |', '前端工程师 ｜'],
    };

    const tokens = deriveCloudTokens(info, 'resume');
    const tokenTexts = new Set(tokens.map(token => token.text));

    expect(tokenTexts.has('软件工程师 |')).toBe(false);
    expect(tokenTexts.has('前端工程师 ｜')).toBe(false);
    expect(tokenTexts.has('软件工程师')).toBe(true);
    expect(tokenTexts.has('前端工程师')).toBe(true);
  });

  it('handles object arrays in education, workExperience, and projectExperience fields', () => {
    const info: ExtractedResumeInfo = {
      name: '林星遥',
      coreSkills: ['C++', 'React'],
      // Object arrays that should be handled gracefully
      education: [
        { school: '四川大学', degree: '电子商务', graduationYear: '2016' },
        { school: '清华大学', degree: '计算机硕士', graduationYear: '2019' },
      ] as unknown as string[],
      workExperience: [
        { companyName: '飞天诚信', workPosition: '软件工程师', workDuration: '2016-2020' },
      ] as unknown as string[],
      projectExperience: [
        { projectName: '网银助手', projectRole: '开发负责人' },
      ] as unknown as string[],
    };

    // Should not throw TypeError
    const tokens = deriveCloudTokens(info, 'resume');

    // Should still derive tokens from string fields
    expect(tokens.some(token => token.text === '林星遥')).toBe(true);
    expect(tokens.some(token => token.text === 'C++')).toBe(true);
    expect(tokens.some(token => token.text === 'React')).toBe(true);
  });
});
