// Resume Extraction Prompt
// Schema-based extraction prompt for resume parsing

import {
  type ResumeFieldDefinition,
  ResumeSchemaGroups,
  getResumeFieldsByGroup,
} from '../schemas/resumeSchema';

/**
 * Get field description for prompt
 */
export const getResumeFieldPromptDescription = (fieldKey: string): string => {
  const descriptions: Record<string, string> = {
    name: '候选人姓名',
    currentPosition: '当前担任的职位，如"高级前端工程师"',
    yearsOfExperience: '总工作年限，如"5年"、"3-5年"',
    coreSkills: '核心技能列表，如["React", "TypeScript", "Node.js"]',
    gender: '性别：男/女',
    dateOfBirth: '出生日期，格式：YYYY-MM-DD',
    age: '年龄',
    location: '当前所在城市',
    phone: '联系电话',
    email: '电子邮箱',
    wechat: '微信号',
    linkedin: 'LinkedIn 链接',
    github: 'GitHub 链接',
    blog: '个人博客链接',
    jobStatus: '在职状态：在职/离职/观望机会/即将离职',
    noticePeriod: '离职通知期，如"1个月"',
    availability: '可到岗时间',
    education: '教育经历列表，包含学校、学历、专业、毕业年份',
    highestDegree: '最高学历：博士/硕士/本科/大专',
    schoolLevel: '学校层次，如"985"、"211"、"海外名校"',
    workExperience: '工作经历列表，包含公司、职位、时间、职责、成就',
    currentCompany: '当前公司名称',
    companyScale: '公司规模',
    projectExperience: '项目经历列表，包含项目名称、角色、技术、成果',
    targetPosition: '目标职位/期望职位',
    targetLocation: '期望工作城市',
    expectedSalary: '期望薪资',
    targetIndustry: '期望行业',
    jobType: '工作类型：全职/兼职/实习/远程',
    strengths: '核心优势和个人亮点',
    summary: '个人简介/自我描述',
    careerGoals: '职业目标和发展方向',
    certifications: '专业认证和证书',
    languages: '语言能力，如["英语", "日语"]',
    patents: '专利',
    publications: '论文/著作',
    awards: '获奖情况',
  };

  return descriptions[fieldKey] || fieldKey;
};

/**
 * Build extraction prompt for resume
 */
export const buildResumeExtractionPrompt = (rawText: string): string => {
  // Build field definitions for prompt
  const fieldDefinitions: string[] = [];

  for (const group of ResumeSchemaGroups) {
    const fields = getResumeFieldsByGroup(group.key);
    if (fields.length === 0) continue;

    fieldDefinitions.push(`\n## ${group.label}`);
    fieldDefinitions.push(group.description || '');

    for (const field of fields) {
      const typeStr = getFieldTypeString(field);
      const desc = getResumeFieldPromptDescription(field.key);
      fieldDefinitions.push(`- ${field.key}: ${desc} (${typeStr})${field.required ? ' [必需]' : ''}`);
    }
  }

  return `你是一位专业的简历解析助手。请从以下简历文本中提取结构化信息。

=== 简历内容 ===
${rawText}
=== 结束 ===

请提取以下字段信息，返回 JSON 格式：

\`\`\`json
{
  "extractedInfo": {
    // 提取的字段信息${fieldDefinitions.join('\n')}
  },
  "generatedTitle": "生成一个简洁的标题（如：姓名·职位）",
  "compactSummary": "生成一句可展示的简短摘要（可选）"
}
\`\`\`

注意事项：
1. 字段名请严格按照上述定义填写
2. 对于数组字段，使用 JSON 数组格式
3. 如果某个字段在简历中没有明确信息，可以留空或省略
4. 顶层字段无法可靠生成时可以省略，不要虚构内容
5. 对于嵌套对象（如 education、workExperience），使用对象数组格式
6. 日期字段使用 YYYY-MM-DD 格式
7. 技能列表请尽量标准化（如统一使用 "React" 而非 "react.js"）
8. 如果简历中有多个同类型信息（如多个工作经历），请全部列出

请直接返回 JSON，不要包含其他解释文字。`;
};

/**
 * Get type string for field
 */
const getFieldTypeString = (field: ResumeFieldDefinition): string => {
  switch (field.type) {
    case 'text':
      return 'string';
    case 'array':
      return 'string[]';
    case 'enum':
      return `enum(${field.options?.join('/')})`;
    case 'date':
      return 'date(YYYY-MM-DD)';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'nested':
      return 'object[]';
    default:
      return 'string';
  }
};

/**
 * Build system prompt for resume extraction
 */
export const buildResumeExtractionSystemPrompt = (): string => {
  return `你是一位专业的简历解析助手，擅长从非结构化的简历文本中提取结构化的候选人信息。

你的任务是：
1. 准确识别简历中的关键信息字段
2. 标准化技能名称（如统一使用 "React" 而不是 "react.js" 或 "ReactJS"）
3. 合并重复信息（如 "name" 和 "candidateName" 取同一个值）
4. 提取教育、工作、项目经历等嵌套结构
5. 生成简洁的标题

输出格式要求：
- 使用标准的 JSON 格式
- 字段名使用 camelCase
- 日期使用 YYYY-MM-DD 格式
- 数组字段确保无重复项`;
};

/**
 * Build few-shot examples for resume extraction
 */
export const buildResumeExtractionExamples = (): Array<{ input: string; output: string }> => {
  return [
    {
      input: `姓名：张三
学历：本科，计算机科学
工作经验：5年
技能：React, Vue, Node.js
公司A 2020-2023 高级工程师
公司B 2018-2020 工程师`,
      output: JSON.stringify({
        extractedInfo: {
          name: '张三',
          currentPosition: '高级工程师',
          yearsOfExperience: '5年',
          coreSkills: ['React', 'Vue', 'Node.js'],
          highestDegree: '本科',
          workExperience: [
            { companyName: '公司A', position: '高级工程师', duration: '2020-2023' },
            { companyName: '公司B', position: '工程师', duration: '2018-2020' },
          ],
        },
        generatedTitle: '张三 · 高级工程师',
      }, null, 2),
    },
  ];
};
