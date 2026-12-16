// Job Extraction Prompt
// Schema-based extraction prompt for job description parsing

import {
  type JobFieldDefinition,
  JobSchemaGroups,
  getJobFieldsByGroup,
} from '../schemas/jobSchema';

/**
 * Get field description for prompt
 */
export const getJobFieldPromptDescription = (fieldKey: string): string => {
  const descriptions: Record<string, string> = {
    position: '职位名称，如"高级前端工程师"',
    company: '公司名称',
    department: '所属部门，如"基础架构部"',
    level: '职级，如"P6"、"T3"、"高级工程师"',
    headcount: '招聘人数',
    reportTo: '汇报对象，如"技术总监"',
    subordinates: '下属人数',
    location: '工作地点，如"北京"、"上海"',
    workMode: '工作模式：全职/兼职/远程/混合',
    workHours: '工作时间，如"弹性工作"、"965"',
    remotePolicy: '远程工作政策',
    startDate: '入职时间要求，如"尽快到岗"',
    salaryRange: '薪资范围，如"30-50K"、"年薪40-60万"',
    salaryStructure: '薪资结构，如"14薪"、"base+bonus"',
    bonus: '奖金/期权信息',
    benefits: '福利待遇列表，如["五险一金", "餐补"]',
    stockOption: '期权/股权信息',
    experienceRequirement: '经验要求，如"3-5年"、"5年以上"',
    degreeRequirement: '学历要求，如"本科及以上"',
    schoolLevel: '学校要求，如"985/211优先"',
    requiredSkills: '技能要求列表',
    hardRequirements: '硬性要求（必须满足）',
    softRequirements: '软性要求（希望满足）',
    mainResponsibilities: '主要职责和工作内容',
    dailyTasks: '日常工作任务',
    projectScope: '项目范围',
    teamCollaboration: '协作范围',
    businessDomain: '业务领域，如"电商"、"短视频"',
    productType: '产品类型，如"ToB"、"ToC"、"SaaS"',
    techStack: '技术栈列表',
    architecture: '架构方向',
    challenges: '技术挑战',
    companySize: '公司规模，如"10000+"、"500-1000人"',
    companyStage: '公司阶段：初创/成长期/成熟期/上市公司/国企/外企',
    companyIndustry: '行业领域',
    companyCulture: '公司文化和价值观',
    fundingInfo: '融资情况',
    companyWebsite: '公司官网',
    interviewProcess: '面试流程，如["HR面", "技术面", "总监面"]',
    interviewRounds: '面试轮次',
    interviewTime: '面试时长',
    decisionTimeline: '反馈周期，如"3个工作日内"',
    preferredBackground: '优先背景',
    niceToHave: '加分项',
    preferredTraits: '期望特质',
    urgencyLevel: '紧急程度：急招/正常/储备',
  };

  return descriptions[fieldKey] || fieldKey;
};

/**
 * Build extraction prompt for job description
 */
export const buildJobExtractionPrompt = (rawText: string): string => {
  // Build field definitions for prompt
  const fieldDefinitions: string[] = [];

  for (const group of JobSchemaGroups) {
    const fields = getJobFieldsByGroup(group.key);
    if (fields.length === 0) continue;

    fieldDefinitions.push(`\n## ${group.label}`);
    fieldDefinitions.push(group.description || '');

    for (const field of fields) {
      const typeStr = getFieldTypeString(field);
      const desc = getJobFieldPromptDescription(field.key);
      fieldDefinitions.push(`- ${field.key}: ${desc} (${typeStr})${field.required ? ' [必需]' : ''}`);
    }
  }

  return `你是一位专业的岗位描述解析助手。请从以下JD文本中提取结构化信息。

=== 岗位描述内容 ===
${rawText}
=== 结束 ===

请提取以下字段信息，返回 JSON 格式：

\`\`\`json
{
  "extractedInfo": {
    // 提取的字段信息${fieldDefinitions.join('\n')}
  },
  "generatedTitle": "生成一个简洁的标题（如：职位@公司）",
  "compactSummary": "生成一句可展示的简短摘要（可选）"
}
\`\`\`

注意事项：
1. 字段名请严格按照上述定义填写
2. 对于数组字段，使用 JSON 数组格式
3. 如果某个字段在JD中没有明确信息，可以留空或省略
4. 顶层字段无法可靠生成时可以省略，不要虚构内容
5. 要求类字段（hardRequirements, softRequirements, mainResponsibilities）尽量完整提取
6. 技能标签请尽量标准化（如统一使用 "React" 而非 "react.js"）
7. 薪资范围保持原格式，同时提取数字范围

请直接返回 JSON，不要包含其他解释文字。`;
};

/**
 * Get type string for field
 */
const getFieldTypeString = (field: JobFieldDefinition): string => {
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
 * Build system prompt for job extraction
 */
export const buildJobExtractionSystemPrompt = (): string => {
  return `你是一位专业的岗位描述解析助手，擅长从非结构化的JD文本中提取结构化的岗位信息。

你的任务是：
1. 准确识别JD中的关键信息字段
2. 标准化技能名称（如统一使用 "React" 而不是 "react.js" 或 "ReactJS"）
3. 区分硬性要求和软性要求
4. 提取完整的职责描述和要求列表
5. 生成简洁的标题

输出格式要求：
- 使用标准的 JSON 格式
- 字段名使用 camelCase
- 数组字段确保无重复项
- 保持原有信息的完整性`;
};

/**
 * Build few-shot examples for job extraction
 */
export const buildJobExtractionExamples = (): Array<{ input: string; output: string }> => {
  return [
    {
      input: `高级前端工程师
公司：某节跳动
部门：抖音团队
要求：
- 本科以上学历，3年以上前端经验
- 熟练掌握 React、TypeScript
- 有大型项目经验优先
职责：
- 负责前端架构设计
- 带领小团队完成需求
薪资：30-50K·14薪`,
      output: JSON.stringify({
        extractedInfo: {
          position: '高级前端工程师',
          company: '某节跳动',
          department: '抖音团队',
          experienceRequirement: '3年以上',
          degreeRequirement: '本科及以上',
          requiredSkills: ['React', 'TypeScript'],
          hardRequirements: ['本科以上学历', '3年以上前端经验', '熟练掌握 React、TypeScript'],
          softRequirements: ['有大型项目经验优先'],
          mainResponsibilities: ['负责前端架构设计', '带领小团队完成需求'],
          salaryRange: '30-50K',
          salaryStructure: '14薪',
        },
        generatedTitle: '高级前端工程师@某节跳动',
      }, null, 2),
    },
  ];
};
