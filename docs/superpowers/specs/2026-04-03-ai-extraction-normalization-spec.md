# AI Extraction Normalization Spec

## Goal
修复AI提取链，使其能够正确处理嵌套JSON结构和平铺字符串字段，确保简历和岗位信息提取完整准确。

## Problem Analysis

### 问题1: 嵌套extractedInfo结构
AI返回的JSON中，extractedInfo字段可能嵌套多层：
```json
{"extractedInfo": {"extractedInfo": {"name": "张三", ...}}}
```
当前解析器只处理了一层嵌套，导致深层嵌套时提取不到数据。

### 问题2: 平铺字符串格式
AI有时将对象数组转换为字符串格式：
```json
{"workExperience": ["companyName: xxx | workPosition: yyy | ..."]}
```
当前逻辑无法将此格式解析回结构化对象，导致工作经历等信息丢失。

### 问题3: Reasoning模式下Token统计缺失
当AI返回thinking/reasoning内容时，UI没有实时显示token使用情况。
- 有thinking字段时：token统计显示为0
- 无thinking字段时：token统计正常

根因：`answer.reasoning`字段存在但`tokenUsage`未被正确计算或传递。

## Solution

### 架构
采用三层规范化管道：unwrap → parse → normalize

1. **Unwrap层**: 递归解包嵌套的extractedInfo结构
2. **Parse层**: 解析平铺字符串格式为结构化对象
3. **Normalize层**: 标准化字段名称（中英文映射）

### 核心模块

**smartNormalizer.ts** (已创建)
- `smartUnwrap()`: 递归解包，支持最大5层嵌套
- `smartParseField()`: 解析"key: value | key2: value2"格式
- `normalizeFieldNames()`: 字段名标准化（如"公司"→"companyName"）
- `smartNormalize()`: 组合以上三个步骤的管道函数

### 集成点

1. **extractionPayloadParser.ts**
   - 在`unwrapExtractionPayload()`中使用`smartUnwrap()`替代原有单层解包逻辑

2. **extractionInterpreterShared.ts**
   - 在`normalizeExtractedInfo()`中使用`smartNormalize()`处理提取的数据
   - 删除冗余的`serializeObjectToString()`函数
   - 删除原有的字段适配逻辑（由smartNormalizer统一处理）

3. **Token统计修复**
   - 检查`extractionDebug.ts`中的token收集逻辑
   - 确保有/无thinking模式都能正确统计token

## Schema Mapping

### 简历字段映射 (Resume Fields)

#### 核心信息
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| name | - | 姓名、名字 |
| currentPosition | position, title | 当前职位、职位、岗位、职称 |
| yearsOfExperience | experience, duration | 工作年限、经验、年限、工作经验 |
| coreSkills | skills, techSkills | 核心技能、技能、专业技能、技术栈 |

#### 个人信息
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| gender | sex | 性别 |
| dateOfBirth | birth, birthday, dob | 出生日期、生日 |
| age | - | 年龄 |
| nationality | - | 国籍 |
| maritalStatus | marriage | 婚姻状况、婚否 |
| location | city, address | 所在地、城市、地址、现居地 |
| hometown | origin | 籍贯、祖籍 |

#### 联系方式
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| phone | mobile, tel | 电话、手机、手机号、联系电话 |
| email | mail | 邮箱、电子邮件 |
| wechat | weixin, wx | 微信、微信号 |
| linkedin | - | LinkedIn、领英 |
| github | gh | GitHub |
| blog | website | 博客、个人网站 |

#### 当前状态
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| jobStatus | status | 在职状态、求职状态 |
| noticePeriod | - | 离职通知期、通知期 |
| availability | - | 可到岗时间、到岗时间 |

#### 教育背景
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| education | edu | 教育经历、学历、教育背景 |
| highestDegree | degree | 最高学历、学位 |
| schoolLevel | schoolRank | 学校层次、学校等级 |
| school | university, college | 学校、院校、大学 |
| major | field | 专业 |
| graduationYear | gradYear | 毕业年份、毕业时间 |

#### 工作经历（嵌套字段）
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| workExperience | experience, career | 工作经历、工作经验、职业经历 |
| companyName | company, org, organization | 公司名称、公司、企业 |
| workPosition | position, title, role | 工作职位、职位、岗位 |
| workDuration | duration, period, time | 任职时间、工作时间、时间段 |
| workDepartment | department, dept | 所在部门、部门 |
| responsibilities | duties, tasks | 职责描述、职责、工作内容 |
| achievements | accomplishments, results | 主要成就、成就、业绩 |
| currentCompany | currentOrg | 当前公司、现公司 |
| companyScale | scale, size | 公司规模、规模 |

#### 项目经历（嵌套字段）
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| projectExperience | projects | 项目经历、项目经验 |
| projectName | project | 项目名称、项目 |
| projectRole | role | 担任角色、角色 |
| projectDuration | projectTime | 项目时间、项目周期 |
| projectDescription | desc, description | 项目描述、描述 |
| projectTechnologies | tech, technologies | 使用技术、技术栈、技术 |
| projectAchievements | projectResults | 项目成果、成果 |

#### 求职意向
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| targetPosition | desiredPosition, expectedPosition | 目标职位、期望职位、求职意向 |
| targetLocation | desiredCity, expectedLocation | 期望城市、目标城市 |
| expectedSalary | salary, expectedPay | 期望薪资、薪资要求 |
| targetIndustry | industry | 期望行业、目标行业 |
| jobType | type | 工作类型、工作性质 |

#### 自我评价
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| strengths | advantages, highlights | 核心优势、优势、亮点 |
| summary | profile, bio, about | 个人简介、简介、自我介绍、自我描述 |
| careerGoals | goals, objective | 职业目标、目标 |

#### 专业能力
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| certifications | certs, certificates | 专业认证、认证、证书 |
| languages | languageSkills | 语言能力、语言 |
| patents | - | 专利 |
| publications | papers, articles | 论文、著作、发表 |
| awards | honors, prizes | 获奖情况、奖项、荣誉 |

### 岗位字段映射 (Job Fields)

#### 核心信息
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| position | title, jobTitle | 职位名称、职位、岗位 |
| company | companyName, org | 公司名称、公司、企业 |
| department | dept | 所属部门、部门 |
| level | grade, rank | 职级、级别、等级 |
| headcount | count, number | 招聘人数、人数 |
| reportTo | report, manager | 汇报对象、汇报给、上级 |
| subordinates | teamSize, manages | 下属人数、下属、团队规模 |

#### 地点与时间
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| location | city, place | 工作地点、地点、城市 |
| workMode | mode, employmentType | 工作模式、工作方式 |
| workHours | hours | 工作时间、工时 |
| remotePolicy | remote | 远程政策、远程工作 |
| startDate | start, entryDate | 入职时间、到岗时间 |

#### 薪酬福利
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| salaryRange | salary, payRange | 薪资范围、薪资、工资范围 |
| salaryStructure | structure | 薪资结构、薪酬结构 |
| bonus | annualBonus | 奖金、年终奖 |
| benefits | perks | 福利待遇、福利、待遇 |
| stockOption | stock, equity, options | 期权、股权、股票 |

#### 任职要求
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| experienceRequirement | expRequired, experience | 经验要求、工作经验要求 |
| degreeRequirement | degreeRequired, educationReq | 学历要求、学位要求 |
| schoolLevel | schoolRequirement | 学校要求、院校要求 |
| requiredSkills | skillsRequired, reqSkills | 技能要求、技术要求 |
| hardRequirements | mustHave, mandatory | 硬性要求、必备要求 |
| softRequirements | preferred, niceToHave | 软性要求、优选要求 |

#### 岗位职责
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| mainResponsibilities | responsibilities, duties | 主要职责、职责 |
| dailyTasks | tasks, routine | 日常工作、日常任务 |
| projectScope | scope | 项目范围、范围 |
| teamCollaboration | collaboration, coordination | 协作范围、协作 |

#### 业务领域
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| businessDomain | domain, business | 业务领域、业务方向 |
| productType | product | 产品类型、产品 |
| techStack | stack, technologies | 技术栈、技术 |
| architecture | arch, systemDesign | 架构方向、架构 |
| challenges | techChallenges | 技术挑战、挑战 |

#### 公司信息
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| companySize | size, scale | 公司规模、规模 |
| companyStage | stage, phase | 公司阶段、发展阶段 |
| companyIndustry | industry, sector | 行业领域、行业 |
| companyCulture | culture | 公司文化、企业文化 |
| fundingInfo | funding, finance | 融资情况、融资 |
| companyWebsite | website, url | 公司官网、官网 |

#### 面试流程
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| interviewProcess | process, stages | 面试流程、流程 |
| interviewRounds | rounds | 面试轮次、轮次 |
| interviewTime | duration | 面试时长、时长 |
| decisionTimeline | timeline, feedbackTime | 反馈周期、决策周期 |

#### 优先条件
| 标准字段 | 英文变体 | 中文变体 |
|---------|---------|---------|
| preferredBackground | background | 优先背景、优先考虑 |
| niceToHave | bonus, plus | 加分项、优先考虑 |
| preferredTraits | traits, qualities | 期望特质、期望 |
| urgencyLevel | urgency, priority | 紧急程度、优先级 |

## Nested Object Field Mapping

### 教育经历对象 (Education Object)
```typescript
{
  school: ['school', 'university', 'college', '学校', '院校', '大学'],
  degree: ['degree', '学历', '学位'],
  major: ['major', 'field', '专业'],
  graduationYear: ['graduationYear', 'gradYear', '毕业年份', '毕业时间']
}
```

### 工作经历对象 (Work Experience Object)
```typescript
{
  companyName: ['companyName', 'company', 'org', '公司名称', '公司', '企业'],
  workPosition: ['workPosition', 'position', 'title', 'role', '工作职位', '职位', '岗位'],
  workDuration: ['workDuration', 'duration', 'period', '任职时间', '工作时间', '时间段'],
  workDepartment: ['workDepartment', 'department', 'dept', '所在部门', '部门'],
  responsibilities: ['responsibilities', 'duties', 'tasks', '职责描述', '职责'],
  achievements: ['achievements', 'accomplishments', 'results', '主要成就', '成就']
}
```

### 项目经历对象 (Project Experience Object)
```typescript
{
  projectName: ['projectName', 'project', '项目名称', '项目'],
  projectRole: ['projectRole', 'role', '担任角色', '角色'],
  projectDuration: ['projectDuration', 'projectTime', '项目时间', '项目周期'],
  projectDescription: ['projectDescription', 'desc', 'description', '项目描述'],
  projectTechnologies: ['projectTechnologies', 'tech', 'technologies', '使用技术', '技术'],
  projectAchievements: ['projectAchievements', 'projectResults', '项目成果', '成果']
}
```

## Testing

### 测试场景
1. 双层嵌套extractedInfo的简历提取
2. 平铺字符串格式的工作经历提取
3. 中英文混合字段名的标准化
4. 岗位提取（与简历共用同一套管道）
5. Reasoning模式下的token统计
6. 无Reasoning模式下的token统计

### 测试数据
- 有thinking字段且成功的response
- 无thinking字段但有response却提取失败的case

## 删除的冗余代码

- `extractionInterpreterShared.ts`中的`serializeObjectToString()`函数
- `adaptResumeToSchema`和`adaptJobToSchema`的调用（由smartNormalizer替代）
- `extractionPayloadParser.ts`中的单层解包逻辑
