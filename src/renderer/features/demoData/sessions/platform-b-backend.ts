import type { DemoSession } from '../types';

const SESSION_ID = 'demo-platform-b-backend-001';

/** 某B后端工程师双模式完整示例的基础问答数据。 */
export const platformBBackend = {
  session: {
    id: SESSION_ID,
    title: '[完整示例] 某B - 后端工程师',
    description: '二面面试回放，覆盖高并发、缓存一致性、消息可靠性与故障治理',
    interviewer: '某B后端二面面试官',
    startedAt: Date.now() - 12 * 60 * 60 * 1000,
    endedAt: Date.now() - 12 * 60 * 60 * 1000 + 52 * 60 * 1000,
    tags: ['后端', '社招', '二面', '完整示例', '双模式'],
    metadata: {
      interviewContext: {
        resume: {
          rawText:
            '周航\n4年后端开发经验，现负责内容平台核心链路。熟悉 Go、Java、MySQL、Redis、Kafka 和 Kubernetes。主导过热点缓存治理与消息链路改造，将核心接口 P99 从 420ms 降至 160ms，并把消费积压恢复时间从 40 分钟缩短到 8 分钟。',
          extractedInfo: {
            name: '周航',
            currentPosition: '后端开发工程师',
            yearsOfExperience: '4',
            coreSkills: ['Go', 'Java', 'MySQL', 'Redis', 'Kafka', 'Kubernetes'],
            currentCompany: '某内容平台',
            responsibilities: ['负责内容分发核心链路', '推进稳定性与容量治理'],
            achievements: [
              '核心接口 P99 降至 160ms',
              '消费积压恢复时间缩短至 8 分钟',
            ],
            targetPosition: '后端开发工程师',
            strengths: ['高并发治理', '可观测性建设', '故障复盘'],
          },
          generatedTitle: '周航 - 4年后端工程师',
          compactSummary: '4年内容平台后端经验，擅长高并发与稳定性治理',
        },
        jobDescription: {
          rawText:
            '负责视频与社区业务后端系统设计和研发，保障高并发核心链路稳定性；要求熟悉 Go 或 Java、MySQL、Redis 和消息队列，具备容量规划、故障治理和跨团队协作能力。',
          extractedInfo: {
            position: '后端开发工程师',
            company: '某B',
            department: '视频业务技术团队',
            experienceRequirement: '3-5年',
            requiredSkills: [
              'Go/Java',
              'MySQL',
              'Redis',
              '消息队列',
              '系统设计',
            ],
            mainResponsibilities: [
              '建设视频与社区业务后端系统',
              '保障高并发核心链路稳定性',
            ],
            hardRequirements: ['具备高并发系统设计经验', '熟悉缓存和消息队列'],
            softRequirements: ['故障复盘能力', '跨团队协作能力'],
          },
          generatedTitle: '某B - 后端工程师',
          compactSummary: '3-5年经验，高并发、缓存、消息队列与稳定性方向',
        },
        compactSummary: '周航（4年后端）面试 某B后端工程师，聚焦高并发与稳定性',
      },
    },
  },
  cards: [
    {
      cardId: `${SESSION_ID}-card-1`,
      questionText:
        '首页热点视频突然获得百倍流量，你会如何设计缓存和限流方案？',
      summary: '通过多级缓存、热点识别、请求合并和分层限流保护核心链路',
      keyPoints: [
        '本地与分布式多级缓存',
        '热点 Key 自动识别',
        '请求合并防击穿',
        '分层限流与降级',
      ],
      explanation:
        '先用历史峰值和突发倍数估算容量，再用本地缓存承接极热点、Redis 承接共享数据，并通过 singleflight 合并回源请求。限流应按入口、用户和下游资源分层设置，同时准备静态兜底和非核心字段降级。方案必须配套命中率、回源量、拒绝率和 P99 延迟监控。',
      reasoning: '先估算容量，再从缓存、并发控制、限流降级和观测闭环逐层回答。',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 920, output: 510 },
      performance: {
        totalDurationMs: 3100,
        streamDeltaCount: 36,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 120_000,
    },
    {
      cardId: `${SESSION_ID}-card-2`,
      questionText: '数据库更新成功但缓存删除失败时，如何保证最终一致性？',
      summary:
        '以数据库为事实源，通过重试、延迟双删或订阅变更日志实现最终一致性',
      keyPoints: [
        '数据库作为事实源',
        '失败重试与死信告警',
        '订阅 binlog 修正缓存',
        '容忍窗口与幂等',
      ],
      explanation:
        '常规读多写少场景可采用先更新数据库再删除缓存，并把删除失败写入可靠重试队列；更高一致性要求下可订阅 binlog 异步修正。需要明确允许的不一致窗口、重试幂等键、死信处理和监控指标，不能把延迟双删当作绝对一致性的保证。',
      reasoning: '区分一致性目标，再说明主流程、失败补偿、幂等和边界。',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 880, output: 470 },
      performance: {
        totalDurationMs: 2950,
        streamDeltaCount: 34,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 480_000,
    },
    {
      cardId: `${SESSION_ID}-card-3`,
      questionText:
        'Kafka 消费者重复消费和消息积压同时发生时，你会如何定位并治理？',
      summary:
        '先通过消费延迟和分区分布定位瓶颈，再用幂等消费、扩容和背压机制治理',
      keyPoints: [
        '按分区观察 Lag',
        '业务幂等键去重',
        '评估消费耗时瓶颈',
        '扩容与背压',
      ],
      explanation:
        '先区分生产突增、分区倾斜、下游变慢和消费者异常四类原因，结合 Lag、单条耗时、重试率和下游延迟定位。重复消费需要在业务层使用稳定幂等键；积压治理则根据瓶颈选择扩分区、增加消费者、批处理或隔离慢任务，并避免无控制扩容压垮下游。',
      reasoning: '先诊断积压来源，再分别处理重复消费和吞吐瓶颈。',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 960, output: 530 },
      performance: {
        totalDurationMs: 3250,
        streamDeltaCount: 39,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 900_000,
    },
    {
      cardId: `${SESSION_ID}-card-4`,
      questionText:
        '请讲一次你主导的线上故障处理，重点说明判断、取舍和复盘落地。',
      summary: '以止损优先、证据定位、分阶段恢复和复盘改进形成故障治理闭环',
      keyPoints: [
        '快速止损与影响面确认',
        '基于监控和变更记录定位',
        '灰度恢复与回滚',
        '复盘行动项闭环',
      ],
      explanation:
        '优质回答应按时间线交代故障影响、个人职责、关键判断和结果。处理中先止损并保护数据，再基于指标、日志和近期变更缩小范围；恢复时使用灰度与回滚门槛。复盘不能只写原因，还要给出负责人、期限、验证方式和后续演练。',
      reasoning: '使用时间线与证据说明个人判断，并用行动项证明复盘真正落地。',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 910, output: 520 },
      performance: {
        totalDurationMs: 3180,
        streamDeltaCount: 37,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 1_320_000,
    },
    {
      cardId: `${SESSION_ID}-card-5`,
      questionText:
        '如果核心推荐接口要从单机房演进到多机房容灾，你会如何制定迁移方案？',
      summary:
        '从容灾目标、数据一致性、流量调度、灰度迁移和演练验证推进多机房建设',
      keyPoints: [
        '明确 RTO 与 RPO',
        '数据复制和冲突策略',
        '流量调度与故障切换',
        '灰度迁移与容灾演练',
      ],
      explanation:
        '先按业务影响确定 RTO、RPO 和降级边界，再梳理状态数据与跨机房依赖。迁移应从只读流量开始灰度，逐步验证容量、复制延迟和回切能力；切换策略需要防止双写冲突和脑裂，并通过定期演练验证，而不是只依赖架构图。',
      reasoning: '先定义目标，再拆数据、流量、依赖、迁移和验证五个层次。',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 1040, output: 590 },
      performance: {
        totalDurationMs: 3460,
        streamDeltaCount: 42,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 1_800_000,
    },
  ],
} satisfies DemoSession;
