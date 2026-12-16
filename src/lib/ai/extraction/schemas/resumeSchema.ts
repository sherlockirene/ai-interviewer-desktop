// Resume Schema Definition - Scheme C
// Standardized field design for resume extraction

export type FieldType = 'text' | 'array' | 'enum' | 'date' | 'number' | 'boolean' | 'nested';
export type DisplayMode = 'chips' | 'list' | 'collapsible' | 'text';

export type ResumeFieldDefinition = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  description?: string;
  options?: string[]; // For enum type
  displayMode?: DisplayMode; // For array type
  fields?: ResumeFieldDefinition[]; // For nested type
};

export type SchemaGroup = {
  key: string;
  label: string;
  description?: string;
};

export type ResumeSchema = {
  groups: SchemaGroup[];
  core: ResumeFieldDefinition[];
  profile: ResumeFieldDefinition[];
  contact: ResumeFieldDefinition[];
  currentStatus: ResumeFieldDefinition[];
  education: ResumeFieldDefinition[];
  workExperience: ResumeFieldDefinition[];
  projectExperience: ResumeFieldDefinition[];
  jobIntention: ResumeFieldDefinition[];
  selfEvaluation: ResumeFieldDefinition[];
  professional: ResumeFieldDefinition[];
};

// Schema Groups
export const ResumeSchemaGroups: SchemaGroup[] = [
  { key: 'core', label: '核心信息', description: '简历最关键的基础信息' },
  { key: 'profile', label: '个人信息', description: '候选人的基本个人信息' },
  { key: 'contact', label: '联系方式', description: '联系方式和社交网络' },
  { key: 'currentStatus', label: '当前状态', description: '求职状态和可用性' },
  { key: 'education', label: '教育背景', description: '学历和学术经历' },
  { key: 'workExperience', label: '工作经历', description: '过往工作经历' },
  { key: 'projectExperience', label: '项目经历', description: '重要项目经验' },
  { key: 'jobIntention', label: '求职意向', description: '期望职位和工作方向' },
  { key: 'selfEvaluation', label: '自我评价', description: '个人优势和特点' },
  { key: 'professional', label: '专业能力', description: '专业技能和认证' },
];

// Core Fields - Most important
export const ResumeCoreFields: ResumeFieldDefinition[] = [
  {
    key: 'name',
    label: '姓名',
    type: 'text',
    required: true,
    description: '候选人姓名',
  },
  {
    key: 'currentPosition',
    label: '当前职位',
    type: 'text',
    description: '当前担任的职位名称',
  },
  {
    key: 'yearsOfExperience',
    label: '工作年限',
    type: 'text',
    description: '总工作年限，如"5年"、"3-5年"',
  },
  {
    key: 'coreSkills',
    label: '核心技能',
    type: 'array',
    displayMode: 'chips',
    description: '核心技能标签，如["React", "Vue", "TypeScript"]',
  },
];

// Profile Fields
export const ResumeProfileFields: ResumeFieldDefinition[] = [
  {
    key: 'gender',
    label: '性别',
    type: 'enum',
    options: ['男', '女'],
  },
  {
    key: 'dateOfBirth',
    label: '出生日期',
    type: 'date',
    description: '格式：YYYY-MM-DD',
  },
  {
    key: 'age',
    label: '年龄',
    type: 'number',
  },
  {
    key: 'nationality',
    label: '国籍',
    type: 'text',
  },
  {
    key: 'maritalStatus',
    label: '婚姻状况',
    type: 'enum',
    options: ['未婚', '已婚', '离异'],
  },
  {
    key: 'location',
    label: '当前所在地',
    type: 'text',
    description: '城市，如"北京"、"上海"',
  },
  {
    key: 'hometown',
    label: '籍贯',
    type: 'text',
  },
];

// Contact Fields
export const ResumeContactFields: ResumeFieldDefinition[] = [
  {
    key: 'phone',
    label: '电话',
    type: 'text',
  },
  {
    key: 'email',
    label: '邮箱',
    type: 'text',
  },
  {
    key: 'wechat',
    label: '微信',
    type: 'text',
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    type: 'text',
  },
  {
    key: 'github',
    label: 'GitHub',
    type: 'text',
  },
  {
    key: 'blog',
    label: '个人博客',
    type: 'text',
  },
];

// Current Status Fields
export const ResumeCurrentStatusFields: ResumeFieldDefinition[] = [
  {
    key: 'jobStatus',
    label: '在职状态',
    type: 'enum',
    options: ['在职', '离职', '观望机会', '即将离职'],
  },
  {
    key: 'noticePeriod',
    label: '离职通知期',
    type: 'text',
    description: '如"1个月"、"3个月"',
  },
  {
    key: 'availability',
    label: '可到岗时间',
    type: 'text',
  },
];

// Education Fields
export const ResumeEducationFields: ResumeFieldDefinition[] = [
  {
    key: 'education',
    label: '教育经历',
    type: 'array',
    displayMode: 'list',
    description: '教育经历列表，每个条目包含学校、学历、专业',
  },
  {
    key: 'highestDegree',
    label: '最高学历',
    type: 'text',
  },
  {
    key: 'schoolLevel',
    label: '学校层次',
    type: 'text',
    description: '如"985"、"211"、"海外名校"',
  },
];

// Work Experience Fields
export const ResumeWorkExperienceFields: ResumeFieldDefinition[] = [
  {
    key: 'workExperience',
    label: '工作经历',
    type: 'array',
    displayMode: 'list',
    description: '工作经历列表，每个条目包含公司名称、职位、任职时间',
  },
  {
    key: 'companyName',
    label: '公司名称',
    type: 'text',
  },
  {
    key: 'workPosition',
    label: '工作职位',
    type: 'text',
  },
  {
    key: 'workDuration',
    label: '任职时间',
    type: 'text',
  },
  {
    key: 'workDepartment',
    label: '所在部门',
    type: 'text',
  },
  {
    key: 'responsibilities',
    label: '职责描述',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'achievements',
    label: '主要成就',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'currentCompany',
    label: '当前公司',
    type: 'text',
  },
  {
    key: 'companyScale',
    label: '公司规模',
    type: 'text',
  },
];

// Project Experience Fields
export const ResumeProjectExperienceFields: ResumeFieldDefinition[] = [
  {
    key: 'projectExperience',
    label: '项目经历',
    type: 'array',
    displayMode: 'collapsible',
    description: '项目经历列表',
  },
  {
    key: 'projectName',
    label: '项目名称',
    type: 'text',
  },
  {
    key: 'projectRole',
    label: '担任角色',
    type: 'text',
  },
  {
    key: 'projectDuration',
    label: '项目时间',
    type: 'text',
  },
  {
    key: 'projectDescription',
    label: '项目描述',
    type: 'text',
  },
  {
    key: 'projectTechnologies',
    label: '使用技术',
    type: 'array',
    displayMode: 'chips',
  },
  {
    key: 'projectAchievements',
    label: '项目成果',
    type: 'array',
    displayMode: 'list',
  },
];

// Job Intention Fields
export const ResumeJobIntentionFields: ResumeFieldDefinition[] = [
  {
    key: 'targetPosition',
    label: '目标职位',
    type: 'text',
  },
  {
    key: 'targetLocation',
    label: '期望城市',
    type: 'text',
  },
  {
    key: 'expectedSalary',
    label: '期望薪资',
    type: 'text',
  },
  {
    key: 'targetIndustry',
    label: '期望行业',
    type: 'text',
  },
  {
    key: 'jobType',
    label: '工作类型',
    type: 'enum',
    options: ['全职', '兼职', '实习', '远程'],
  },
];

// Self Evaluation Fields
export const ResumeSelfEvaluationFields: ResumeFieldDefinition[] = [
  {
    key: 'strengths',
    label: '核心优势',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'summary',
    label: '个人简介',
    type: 'text',
  },
  {
    key: 'careerGoals',
    label: '职业目标',
    type: 'text',
  },
];

// Professional Fields
export const ResumeProfessionalFields: ResumeFieldDefinition[] = [
  {
    key: 'certifications',
    label: '专业认证',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'languages',
    label: '语言能力',
    type: 'array',
    displayMode: 'chips',
  },
  {
    key: 'patents',
    label: '专利',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'publications',
    label: '论文/著作',
    type: 'array',
    displayMode: 'list',
  },
  {
    key: 'awards',
    label: '获奖情况',
    type: 'array',
    displayMode: 'list',
  },
];

// Complete Schema Object
export const ResumeSchema: ResumeSchema = {
  groups: ResumeSchemaGroups,
  core: ResumeCoreFields,
  profile: ResumeProfileFields,
  contact: ResumeContactFields,
  currentStatus: ResumeCurrentStatusFields,
  education: ResumeEducationFields,
  workExperience: ResumeWorkExperienceFields,
  projectExperience: ResumeProjectExperienceFields,
  jobIntention: ResumeJobIntentionFields,
  selfEvaluation: ResumeSelfEvaluationFields,
  professional: ResumeProfessionalFields,
};

// Utility Functions
const allResumeFields: ResumeFieldDefinition[] = [
  ...ResumeCoreFields,
  ...ResumeProfileFields,
  ...ResumeContactFields,
  ...ResumeCurrentStatusFields,
  ...ResumeEducationFields,
  ...ResumeWorkExperienceFields,
  ...ResumeProjectExperienceFields,
  ...ResumeJobIntentionFields,
  ...ResumeSelfEvaluationFields,
  ...ResumeProfessionalFields,
];

export const getResumeFieldByKey = (key: string): ResumeFieldDefinition | undefined => {
  return allResumeFields.find(f => f.key === key);
};

export const getResumeGroupByKey = (key: string): SchemaGroup | undefined => {
  return ResumeSchemaGroups.find(g => g.key === key);
};

export const getAllResumeFieldDefinitions = (): ResumeFieldDefinition[] => {
  return allResumeFields;
};

export const getResumeFieldsByGroup = (groupKey: string): ResumeFieldDefinition[] => {
  switch (groupKey) {
    case 'core':
      return ResumeCoreFields;
    case 'profile':
      return ResumeProfileFields;
    case 'contact':
      return ResumeContactFields;
    case 'currentStatus':
      return ResumeCurrentStatusFields;
    case 'education':
      return ResumeEducationFields;
    case 'workExperience':
      return ResumeWorkExperienceFields;
    case 'projectExperience':
      return ResumeProjectExperienceFields;
    case 'jobIntention':
      return ResumeJobIntentionFields;
    case 'selfEvaluation':
      return ResumeSelfEvaluationFields;
    case 'professional':
      return ResumeProfessionalFields;
    default:
      return [];
  }
};

export const getResumeGroupForField = (fieldKey: string): SchemaGroup | undefined => {
  for (const group of ResumeSchemaGroups) {
    const fields = getResumeFieldsByGroup(group.key);
    if (fields.some(f => f.key === fieldKey)) {
      return group;
    }
  }
  return undefined;
};
