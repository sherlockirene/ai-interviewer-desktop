// 可交互原型的简历/岗位上下文 fixture：原文、结构化提取结果与
// 流式展示文本。仅供 MainScreenPrototype story 使用，不进入产品代码。
import type {
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';

/** 简历原文：上传后填入草稿输入框。 */
export const PROTO_RESUME_RAW = [
  '张三 | 资深后端工程师 | 6 年经验',
  '联系方式：zhangsan@example.com · 138****8888 · 杭州',
  '',
  '工作经历：',
  '某头部电商（2021.03 - 至今） 交易中台组 · 资深后端工程师',
  '- 负责订单核心链路，QPS 峰值 12w，可用性 99.99%',
  '- 主导缓存一致性改造，延迟双删 + binlog 补偿，脏读率下降 98%',
  '某互联网金融公司（2019.06 - 2021.02） 支付网关组 · 后端工程师',
  '- 设计对账系统，日均处理流水 2000w 笔',
  '某软件外包公司（2018.07 - 2019.05） Java 开发工程师',
  '',
  '项目经历：',
  '- 订单履约中台：DDD 分层 + 状态机驱动，重构后事故率下降 70%',
  '- 秒杀网关：令牌桶 + Redis 预扣库存，支撑 618 峰值流量',
  '- 分布式任务调度平台：分片广播 + 故障转移，接入 40+ 业务方',
  '',
  '技能：Java / Spring Cloud / Redis / MySQL / Kafka',
  '教育：某大学 计算机科学与技术 本科（2014 - 2018）',
].join('\n');

/** 简历结构化提取结果：动态字段，供词云与详情展示。 */
export const PROTO_RESUME_EXTRACTED: Record<string, unknown> = {
  name: '张三',
  title: '资深后端工程师',
  yearsOfExperience: '6 年',
  currentCompany: '某头部电商',
  education: '某大学 · 计算机科学与技术 · 本科',
  coreSkills: [
    'Java',
    'Spring Cloud',
    'Redis',
    'MySQL',
    'Kafka',
    'Spring Boot',
    'JVM 调优',
    'MyBatis',
  ],
  domainExpertise: [
    '高并发',
    '缓存一致性',
    '分布式事务',
    '订单履约',
    '支付对账',
    '秒杀架构',
    '消息队列',
    '分库分表',
  ],
  projectHighlights: [
    '延迟双删',
    'binlog 补偿',
    '令牌桶限流',
    'Redis 预扣库存',
    '状态机驱动',
    'DDD 分层',
    '分片广播',
    '故障转移',
  ],
  achievements: [
    'QPS 峰值 12w',
    '可用性 99.99%',
    '脏读率下降 98%',
    '事故率下降 70%',
  ],
  workExperience: [
    {
      company: '某头部电商',
      role: '资深后端工程师（交易中台）',
      period: '2021.03 - 至今',
      highlight: '订单核心链路 QPS 峰值 12w，缓存一致性改造脏读率下降 98%',
    },
    {
      company: '某互联网金融公司',
      role: '后端工程师（支付网关）',
      period: '2019.06 - 2021.02',
      highlight: '对账系统日均处理流水 2000w 笔',
    },
    {
      company: '某软件外包公司',
      role: 'Java 开发工程师',
      period: '2018.07 - 2019.05',
      highlight: '交付多个企业级 Java 项目',
    },
  ],
  projectExperience: [
    {
      name: '订单履约中台',
      highlight: 'DDD 分层 + 状态机驱动，重构后事故率下降 70%',
    },
    {
      name: '秒杀网关',
      highlight: '令牌桶 + Redis 预扣库存，支撑 618 峰值流量',
    },
    {
      name: '分布式任务调度平台',
      highlight: '分片广播 + 故障转移，接入 40+ 业务方',
    },
  ],
};

/** 简历提取完成后的完整 ResumeInfo。 */
export const PROTO_RESUME_INFO: ResumeInfo = {
  rawText: PROTO_RESUME_RAW,
  extractedInfo: PROTO_RESUME_EXTRACTED,
  generatedTitle: '张三 · 资深后端工程师',
  compactSummary:
    '6 年后端经验，现任某头部电商交易中台资深工程师，' +
    '擅长高并发订单链路与缓存一致性治理。',
  extractionModel: 'qwen-max',
};

/** 岗位 JD 原文。 */
export const PROTO_JOB_RAW = [
  '高级后端工程师（交易中台） · 某头部电商 · 杭州',
  '职级：P7 · 薪资：40k-60k · 16 薪',
  '',
  '岗位职责：',
  '1. 负责交易中台订单、库存核心域的架构设计与迭代；',
  '2. 保障大促场景下核心链路的高可用与数据一致性；',
  '3. 主导缓存、消息等中间件在交易场景的最佳实践落地；',
  '4. 参与团队技术规划，指导初级工程师成长。',
  '',
  '任职要求：',
  '- 5 年以上后端开发经验，本科及以上学历；',
  '- 精通 Java 技术栈，深入理解 Redis、MySQL 原理；',
  '- 有分布式系统设计经验，熟悉一致性与幂等方案；',
  '- 加分项：Kafka 深度使用经验、K8s 云原生实践。',
].join('\n');

/** 岗位结构化提取结果。 */
export const PROTO_JOB_EXTRACTED: Record<string, unknown> = {
  position: '高级后端工程师（交易中台）',
  company: '某头部电商',
  level: 'P7',
  location: '杭州',
  salary: '40k-60k · 16 薪',
  experienceRequired: '5 年以上',
  educationRequired: '本科及以上',
  requiredSkills: [
    'Java',
    'Redis',
    'MySQL',
    '分布式系统',
    'Spring Cloud',
    '高并发架构',
    '数据一致性',
    '幂等设计',
  ],
  bonusSkills: ['Kafka', 'K8s', '云原生', 'Service Mesh'],
  businessDomain: ['交易中台', '订单域', '库存域', '大促保障', '核心链路'],
  techKeywords: [
    '缓存治理',
    '消息中间件',
    '限流降级',
    '容量规划',
    '链路追踪',
    '灰度发布',
  ],
  mainResponsibilities: [
    '交易中台订单、库存核心域架构设计与迭代',
    '大促场景核心链路高可用与数据一致性保障',
    '缓存、消息中间件在交易场景的最佳实践落地',
    '参与技术规划并指导初级工程师',
  ],
};

/** 岗位提取完成后的完整 JobDescriptionInfo。 */
export const PROTO_JOB_INFO: JobDescriptionInfo = {
  rawText: PROTO_JOB_RAW,
  extractedInfo: PROTO_JOB_EXTRACTED,
  generatedTitle: '某头部电商 · 高级后端工程师（交易中台）',
  compactSummary:
    'P7 级交易中台后端岗位，要求精通 Java/Redis/MySQL，' +
    '侧重高可用与数据一致性能力。',
  extractionModel: 'qwen-max',
};
