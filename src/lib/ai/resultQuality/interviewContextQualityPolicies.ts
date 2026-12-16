// 简历与岗位上下文提取的稳定 V1 质量契约。

import type { TaskResultQualityPolicy } from './taskResultQuality';

/** 简历上下文核心完整度 V1；新增 Prompt 字段默认不进入分母。 */
export const INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1: TaskResultQualityPolicy =
  {
    version: 'resume-context-quality-v1',
    groups: [
      {
        id: 'identity',
        label: '身份与当前状态',
        weight: 20,
        requirements: [
          { id: 'identity', paths: ['name'] },
          {
            id: 'current_status',
            paths: [
              'currentPosition',
              'yearsOfExperience',
              'location',
              'jobStatus',
            ],
          },
        ],
      },
      {
        id: 'experience',
        label: '工作或项目经历',
        weight: 30,
        requirements: [
          {
            id: 'experience_subject',
            /** 兼容旧标量数组和已知结构化经历字段；未知子字段不参与核心判定。 */
            paths: [
              'workExperience[]',
              'workExperience[].company',
              'workExperience[].companyName',
              'workExperience[].position',
              'workExperience[].role',
              'projectExperience[]',
              'projectExperience[].name',
              'projectExperience[].projectName',
              'projectExperience[].role',
              'projectExperience[].projectRole',
              'currentCompany',
              'companyName',
            ],
          },
          {
            id: 'experience_detail',
            paths: [
              'workExperience[].position',
              'workExperience[].role',
              'workExperience[].description',
              'workExperience[].responsibilities[]',
              'projectExperience[].role',
              'projectExperience[].description',
              'projectExperience[].name',
              'projectExperience[].projectName',
              'responsibilities[]',
              'achievements[]',
            ],
          },
        ],
      },
      {
        id: 'capabilities',
        label: '技能与能力',
        weight: 25,
        requirements: [
          {
            id: 'skills',
            paths: [
              'coreSkills[]',
              'skills[]',
              'technicalSkills[]',
              'projectTechnologies[]',
              'languages[]',
            ],
          },
          {
            id: 'capability_evidence',
            paths: [
              'strengths[]',
              /** 兼容模型把数组型核心优势返回为单个有效字符串。 */
              'strengths',
              'achievements[]',
              'projectAchievements[]',
              'certifications[]',
            ],
          },
        ],
      },
      {
        id: 'education',
        label: '教育背景',
        weight: 10,
        requirements: [
          {
            id: 'education',
            /** 保留旧字符串数组兼容，同时声明教育对象的稳定叶子字段。 */
            paths: [
              'education[]',
              'education[].school',
              'education[].schoolName',
              'education[].university',
              'education[].degree',
              'education[].major',
              'education[].graduationYear',
              'highestDegree',
              'schoolLevel',
            ],
          },
        ],
      },
      {
        id: 'intention',
        label: '求职方向',
        weight: 15,
        requirements: [
          {
            id: 'target',
            paths: ['targetPosition', 'targetIndustry', 'jobType'],
          },
          {
            id: 'conditions',
            paths: ['targetLocation', 'expectedSalary'],
          },
        ],
      },
    ],
  };

/** 岗位上下文核心完整度 V1；新增 Prompt 字段默认不进入分母。 */
export const INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1: TaskResultQualityPolicy =
  {
    version: 'job-context-quality-v1',
    groups: [
      {
        id: 'positioning',
        label: '岗位定位',
        weight: 25,
        requirements: [
          { id: 'position', paths: ['position', 'title'] },
          {
            id: 'organization',
            paths: ['company', 'department', 'level'],
          },
        ],
      },
      {
        id: 'requirements',
        label: '任职要求',
        weight: 30,
        requirements: [
          {
            id: 'background',
            paths: [
              'experienceRequirement',
              'degreeRequirement',
              'hardRequirements[]',
            ],
          },
          {
            id: 'skills',
            paths: ['requiredSkills[]', 'softRequirements[]'],
          },
        ],
      },
      {
        id: 'responsibilities',
        label: '工作职责',
        weight: 25,
        requirements: [
          {
            id: 'responsibilities',
            paths: ['mainResponsibilities[]', 'dailyTasks[]'],
          },
          {
            id: 'scope',
            paths: ['projectScope', 'teamCollaboration'],
          },
        ],
      },
      {
        id: 'business',
        label: '业务与技术',
        weight: 10,
        requirements: [
          {
            id: 'business',
            paths: [
              'businessDomain',
              'productType',
              'techStack[]',
              'challenges[]',
            ],
          },
        ],
      },
      {
        id: 'conditions',
        label: '工作条件',
        weight: 10,
        requirements: [
          {
            id: 'conditions',
            paths: ['location', 'workMode', 'salaryRange', 'benefits[]'],
          },
        ],
      },
    ],
  };
