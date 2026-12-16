// Job Schema Definition - Scheme C
// Standardized field design for job description extraction

import type { FieldType, DisplayMode, SchemaGroup } from './resumeSchema';

export type JobFieldDefinition = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  description?: string;
  options?: string[];
  displayMode?: DisplayMode;
  fields?: JobFieldDefinition[];
};

export type JobSchema = {
  groups: SchemaGroup[];
  core: JobFieldDefinition[];
  location: JobFieldDefinition[];
  compensation: JobFieldDefinition[];
  requirements: JobFieldDefinition[];
  responsibilities: JobFieldDefinition[];
  business: JobFieldDefinition[];
  company: JobFieldDefinition[];
  process: JobFieldDefinition[];
  preference: JobFieldDefinition[];
};

// Schema Groups
export const JobSchemaGroups: SchemaGroup[] = [
  { key: 'core', label: '核心信息', description: '岗位最关键的基础信息' },
  { key: 'location', label: '地点与时间', description: '工作地点和时间安排' },
  { key: 'compensation', label: '薪酬福利', description: '薪资和福利待遇' },
  { key: 'requirements', label: '任职要求', description: '硬性/软性要求、技能要求' },
  { key: 'responsibilities', label: '岗位职责', description: '日常工作内容和职责' },
  { key: 'business', label: '业务领域', description: '业务方向和技术栈' },
  { key: 'company', label: '公司信息', description: '公司背景和规模' },
  { key: 'process', label: '面试流程', description: '面试安排和流程' },
  { key: 'preference', label: '优先条件', description: '加分项和优先条件' },
];

// Core Fields
export const JobCoreFields: JobFieldDefinition[] = [
  {
    key: 'position',
    label: '职位名称',
    type: 'text',
    required: true,
    description: '岗位名称，如"高级前端工程师"',
  },
  {
    key: 'company',
    label: '公司名称',
    type: 'text',
    required: true,
  },
  {
    key: 'department',
    label: '所属部门',
    type: 'text',
    description: '如"基础架构部"、"用户增长部"',
  },
  {
    key: 'level',
    label: '职级',
    type: 'text',
    description: '如"P6"、"T3"、"高级工程师"',
  },
  {
    key: 'headcount',
    label: '招聘人数',
    type: 'text',
  },
  {
    key: 'reportTo',
    label: '汇报对象',
    type: 'text',
    description: '如"技术总监"、"前端负责人"',
  },
  {
    key: 'subordinates',
    label: '下属人数',
    type: 'text',
  },
];

// Location Fields
export const JobLocationFields: JobFieldDefinition[] = [
  {
    key: 'location',
    label: '工作地点',
    type: 'text',
    description: '城市，如"北京"、"上海"、"杭州"',
  },
  {
    key: 'workMode',
    label: '工作模式',
    type: 'enum',
    options: ['全职', '兼职', '远程', '混合'],
  },
  {
    key: 'workHours',
    label: '工作时间',
    type: 'text',
    description: '如"弹性工作"、"996"、"965"',
  },
  {
    key: 'remotePolicy',
    label: '远程政策',
    type: 'text',
  },
  {
    key: 'startDate',
    label: '入职时间',
    type: 'text',
    description: '如"尽快到岗"、"年后入职"',
  },
];

// Compensation Fields
export const JobCompensationFields: JobFieldDefinition[] = [
  {
    key: 'salaryRange',
    label: '薪资范围',
    type: 'text',
    description: '如"30-50K"、"年薪40-60万"',
  },
  {
    key: 'salaryStructure',
    label: '薪资结构',
    type: 'text',
    description: '如"14薪"、"16薪"、"base+bonus"',
  },
  {
    key: 'bonus',
    label: '奖金/期权',
    type: 'text',
  },
  {
    key: 'benefits',
    label: '福利待遇',
    type: 'array',
    displayMode: 'list',
    description: '如["五险一金", "餐补", "交通补"]',
  },
  {
    key: 'stockOption',
    label: '期权/股权',
    type: 'text',
  },
];

// Requirements Fields
export const JobRequirementsFields: JobFieldDefinition[] = [
  {
    key: 'experienceRequirement',
    label: '经验要求',
    type: 'text',
    description: '如"3-5年"、"5年以上"',
  },
  {
    key: 'degreeRequirement',
    label: '学历要求',
    type: 'text',
    description: '如"本科及以上"、"硕士优先"',
  },
  {
    key: 'schoolLevel',
    label: '学校要求',
    type: 'text',
    description: '如"985/211优先"、"海外名校"',
  },
  {
    key: 'requiredSkills',
    label: '技能要求',
    type: 'array',
    displayMode: 'chips',
    description: '核心技能标签',
  },
  {
    key: 'hardRequirements',
    label: '硬性要求',
    type: 'array',
    displayMode: 'collapsible',
    description: '必须满足的条件',
  },
  {
    key: 'softRequirements',
    label: '软性要求',
    type: 'array',
    displayMode: 'list',
    description: '希望满足的条件',
  },
];

// Responsibilities Fields
export const JobResponsibilitiesFields: JobFieldDefinition[] = [
  {
    key: 'mainResponsibilities',
    label: '主要职责',
    type: 'array',
    displayMode: 'collapsible',
    description: '日常工作内容和责任',
  },
  {
    key: 'dailyTasks',
    label: '日常工作',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'projectScope',
    label: '项目范围',
    type: 'text',
  },
  {
    key: 'teamCollaboration',
    label: '协作范围',
    type: 'text',
  },
];

// Business Fields
export const JobBusinessFields: JobFieldDefinition[] = [
  {
    key: 'businessDomain',
    label: '业务领域',
    type: 'text',
    description: '如"电商"、"短视频"、"AI"',
  },
  {
    key: 'productType',
    label: '产品类型',
    type: 'text',
    description: '如"ToB"、"ToC"、"SaaS"',
  },
  {
    key: 'techStack',
    label: '技术栈',
    type: 'array',
    displayMode: 'chips',
  },
  {
    key: 'architecture',
    label: '架构方向',
    type: 'text',
  },
  {
    key: 'challenges',
    label: '技术挑战',
    type: 'array',
    displayMode: 'list',
  },
];

// Company Fields
export const JobCompanyFields: JobFieldDefinition[] = [
  {
    key: 'companySize',
    label: '公司规模',
    type: 'text',
    description: '如"10000+"、"500-1000人"',
  },
  {
    key: 'companyStage',
    label: '公司阶段',
    type: 'enum',
    options: ['初创', '成长期', '成熟期', '上市公司', '国企', '外企'],
  },
  {
    key: 'companyIndustry',
    label: '行业领域',
    type: 'text',
  },
  {
    key: 'companyCulture',
    label: '公司文化',
    type: 'text',
  },
  {
    key: 'fundingInfo',
    label: '融资情况',
    type: 'text',
  },
  {
    key: 'companyWebsite',
    label: '公司官网',
    type: 'text',
  },
];

// Interview Process Fields
export const JobProcessFields: JobFieldDefinition[] = [
  {
    key: 'interviewProcess',
    label: '面试流程',
    type: 'array',
    displayMode: 'list',
    description: '如["HR电话面", "技术面", "总监面"]',
  },
  {
    key: 'interviewRounds',
    label: '面试轮次',
    type: 'text',
  },
  {
    key: 'interviewTime',
    label: '面试时长',
    type: 'text',
  },
  {
    key: 'decisionTimeline',
    label: '反馈周期',
    type: 'text',
    description: '如"3个工作日内"、"一周左右"',
  },
];

// Preference Fields (Nice to Have)
export const JobPreferenceFields: JobFieldDefinition[] = [
  {
    key: 'preferredBackground',
    label: '优先背景',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'niceToHave',
    label: '加分项',
    type: 'array',
    displayMode: 'chips',
    description: '有则更好的条件',
  },
  {
    key: 'preferredTraits',
    label: '期望特质',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'urgencyLevel',
    label: '紧急程度',
    type: 'enum',
    options: ['急招', '正常', '储备'],
  },
];

// Complete Schema Object
export const JobSchema: JobSchema = {
  groups: JobSchemaGroups,
  core: JobCoreFields,
  location: JobLocationFields,
  compensation: JobCompensationFields,
  requirements: JobRequirementsFields,
  responsibilities: JobResponsibilitiesFields,
  business: JobBusinessFields,
  company: JobCompanyFields,
  process: JobProcessFields,
  preference: JobPreferenceFields,
};

// Utility Functions
const allJobFields: JobFieldDefinition[] = [
  ...JobCoreFields,
  ...JobLocationFields,
  ...JobCompensationFields,
  ...JobRequirementsFields,
  ...JobResponsibilitiesFields,
  ...JobBusinessFields,
  ...JobCompanyFields,
  ...JobProcessFields,
  ...JobPreferenceFields,
];

export const getJobFieldByKey = (key: string): JobFieldDefinition | undefined => {
  return allJobFields.find(f => f.key === key);
};

export const getJobGroupByKey = (key: string): SchemaGroup | undefined => {
  return JobSchemaGroups.find(g => g.key === key);
};

export const getAllJobFieldDefinitions = (): JobFieldDefinition[] => {
  return allJobFields;
};

export const getJobFieldsByGroup = (groupKey: string): JobFieldDefinition[] => {
  switch (groupKey) {
    case 'core':
      return JobCoreFields;
    case 'location':
      return JobLocationFields;
    case 'compensation':
      return JobCompensationFields;
    case 'requirements':
      return JobRequirementsFields;
    case 'responsibilities':
      return JobResponsibilitiesFields;
    case 'business':
      return JobBusinessFields;
    case 'company':
      return JobCompanyFields;
    case 'process':
      return JobProcessFields;
    case 'preference':
      return JobPreferenceFields;
    default:
      return [];
  }
};

export const getJobGroupForField = (fieldKey: string): SchemaGroup | undefined => {
  for (const group of JobSchemaGroups) {
    const fields = getJobFieldsByGroup(group.key);
    if (fields.some(f => f.key === fieldKey)) {
      return group;
    }
  }
  return undefined;
};
