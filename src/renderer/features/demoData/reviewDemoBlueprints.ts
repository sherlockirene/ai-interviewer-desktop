import type { DemoReviewSessionBlueprint } from './reviewDemoTypes';

export const DEMO_REVIEW_BLUEPRINTS: DemoReviewSessionBlueprint[] = [
  {
    sessionId: 'demo-bytedance-fe-001',
    candidateReview: true,
    interviewerReview: true,
    cards: [
      {
        candidateAnswerText:
          'Fiber 把渲染工作拆成链表节点，让 React 能暂停、恢复并按优先级调度。旧的递归协调一旦开始就很难中断，所以复杂页面容易阻塞主线程。我会进一步结合双缓存树和提交阶段解释更新如何最终生效。',
        scores: {
          relevance: 90,
          reliability: 85,
          coverage: 80,
          substantiation: 75,
          clarity: 85,
        },
        strength: '准确说明了可中断工作单元和调度价值。',
        gap: '没有完整区分协调阶段与提交阶段。',
        action: '补充双缓存树、优先级和 commit 不可中断三个关键边界。',
        competency: 'React 运行机制',
        risk: '',
      },
      {
        candidateAnswerText:
          '我会先用真实用户监控拆解首屏耗时，再按资源体积、请求瀑布和主线程任务定位瓶颈。之前项目通过路由拆包、图片格式治理、Brotli 和 CDN，把首屏从 3.2 秒降到 1.1 秒，并设置性能预算防止回退。',
        scores: {
          relevance: 95,
          reliability: 90,
          coverage: 90,
          substantiation: 95,
          clarity: 90,
        },
        strength: '从诊断、优化到防回退形成了完整闭环。',
        gap: '缺少弱网与低端设备下的验证口径。',
        action: '补充设备分层、P75 指标和灰度观察窗口。',
        competency: '前端性能治理',
        risk: '',
      },
      {
        candidateAnswerText:
          '微前端适合团队边界稳定、需要独立发布的大型系统。我主导过从 qiankun 到 Module Federation 的迁移，主要解决重复依赖和发布耦合，但样式隔离、运行时故障和共享依赖版本仍需治理。',
        scores: {
          relevance: 90,
          reliability: 85,
          coverage: 80,
          substantiation: 80,
          clarity: 85,
        },
        strength: '能够结合真实迁移经验说明收益和代价。',
        gap: '故障隔离与回滚策略没有落到操作层。',
        action: '补充子应用熔断、版本兼容矩阵和独立回滚流程。',
        competency: '前端架构设计',
        risk: '',
      },
      {
        candidateAnswerText:
          'Vue 通过 Proxy 收集依赖，更新时能更精确找到受影响组件；React 更强调状态变更后重新执行组件，再通过协调过程判断更新范围。两者没有绝对性能优劣，最终取决于组件粒度、更新频率和开发约束。',
        scores: {
          relevance: 85,
          reliability: 80,
          coverage: 75,
          substantiation: 65,
          clarity: 85,
        },
        strength: '避免了简单比较框架快慢，指出了更新模型差异。',
        gap: '缺少调度、编译优化和实际测量证据。',
        action: '用一个高频更新场景说明两种模型的观测与优化方式。',
        competency: '框架原理比较',
        risk: '性能判断的实证深度仍需核验',
      },
      {
        candidateAnswerText:
          'Promise.all 可以给每个 Promise 挂完成回调，用数组按原索引保存结果并计数；任意一个 reject 就立即 reject，全部 fulfilled 后 resolve。还需要处理空数组、普通值转换和重复回调保护。',
        scores: {
          relevance: 95,
          reliability: 90,
          coverage: 85,
          substantiation: 80,
          clarity: 90,
        },
        strength: '核心状态机和顺序保持规则说明准确。',
        gap: '没有主动说明 thenable 同化的兼容边界。',
        action: '补充 Promise.resolve 包装输入以及空数组立即完成。',
        competency: 'JavaScript 异步基础',
        risk: '',
      },
    ],
  },
  {
    sessionId: 'demo-xiaohongshu-pm-001',
    candidateReview: true,
    interviewerReview: true,
    cards: [
      {
        candidateAnswerText:
          '我把内容社区飞轮理解为优质内容吸引消费，互动反馈激励创作者继续生产，更多内容又提升用户留存。某红薯还需要推荐分发和社区治理共同维持飞轮，但我会先看优质内容供给、互动率和创作者留存三个指标。',
        scores: {
          relevance: 85,
          reliability: 80,
          coverage: 75,
          substantiation: 65,
          clarity: 85,
        },
        strength: '正确建立了内容、用户互动与创作者供给的循环。',
        gap: '指标与飞轮各环节的因果关系还不够具体。',
        action: '按供给、分发、消费、反馈四环分别给出一个指标和验证方式。',
        competency: '内容生态理解',
        risk: '',
      },
      {
        candidateAnswerText:
          '我先通过漏斗发现注册后创建项目这一步流失最高，再访谈用户确认是步骤多且不知道从哪里开始。随后减少必填字段、加入分步任务和行业模板，通过 A/B 测试把激活率从 22% 提升到 30%，提升约 35%。',
        scores: {
          relevance: 95,
          reliability: 90,
          coverage: 90,
          substantiation: 95,
          clarity: 90,
        },
        strength: '问题定位、方案验证和量化结果形成完整闭环。',
        gap: '没有说明实验周期及是否牺牲后续留存。',
        action: '补充样本周期、护栏指标和上线后的持续观察结果。',
        competency: '用户增长实验',
        risk: '',
      },
      {
        candidateAnswerText:
          '创作者激励可以分流量、经济和成长三类。优质内容获得曝光，成熟创作者获得商业化机会，不同等级提供不同工具。我会通过发布频次和创作者留存判断效果。',
        scores: {
          relevance: 80,
          reliability: 70,
          coverage: 65,
          substantiation: 60,
          clarity: 75,
        },
        strength: '能够从不同需求层次拆解激励方式。',
        gap: '缺少内容质量约束、作弊风险和分层实验路径。',
        action: '增加质量护栏、冷启动策略和分层实验，说明激励失效时如何调整。',
        competency: '创作者产品设计',
        risk: '方案对激励副作用考虑不足',
      },
      {
        candidateAnswerText:
          '我会同时观察内容供给、用户消费、互动质量和商业化，避免只看 DAU。供给看优质发布量，消费看有效阅读和留存，互动要排除刷量，商业化看收入同时关注用户体验。我会用分层看板识别某一侧增长是否透支另一侧。',
        scores: {
          relevance: 90,
          reliability: 85,
          coverage: 85,
          substantiation: 80,
          clarity: 85,
        },
        strength: '建立了兼顾生态多方的指标框架并考虑指标制衡。',
        gap: '北极星指标和异常阈值仍未明确。',
        action: '指定一个阶段性北极星指标，并说明与三项护栏指标的联动规则。',
        competency: '产品指标体系',
        risk: '',
      },
    ],
  },
  {
    sessionId: 'demo-platform-b-backend-001',
    candidateReview: true,
    interviewerReview: true,
    cards: [
      {
        candidateAnswerText:
          '我会用 Redis 缓存热点视频信息，入口加限流，缓存失效时加锁避免击穿。如果流量特别大就扩容服务，并对非核心字段做降级。',
        scores: {
          relevance: 75,
          reliability: 60,
          coverage: 55,
          substantiation: 45,
          clarity: 70,
        },
        strength: '识别了缓存击穿、限流和降级三个核心方向。',
        gap: '没有容量估算、热点识别、分层限流和可观测指标。',
        action:
          '先给出峰值假设，再按多级缓存、请求合并、限流降级和监控闭环展开。',
        competency: '高并发流量治理',
        risk: '高并发方案停留在组件罗列层面',
      },
      {
        candidateAnswerText:
          '数据库应作为事实源，更新成功后删除缓存；删除失败写入可靠重试队列，并设置幂等键和死信告警。对一致性要求更高的链路，我会订阅 binlog 修正缓存，同时明确业务能接受的不一致窗口。',
        scores: {
          relevance: 85,
          reliability: 80,
          coverage: 75,
          substantiation: 70,
          clarity: 85,
        },
        strength: '主流程、失败补偿和一致性边界说明完整。',
        gap: '没有说明重试期间旧值回填的竞态处理。',
        action: '补充版本号或逻辑时间戳，阻止旧事件覆盖新缓存。',
        competency: '缓存一致性',
        risk: '',
      },
      {
        candidateAnswerText:
          '我先按分区看 Lag，区分流量突增、分区倾斜、消费者变慢和下游故障。重复消费用业务幂等键去重；积压时先隔离慢任务，再根据瓶颈增加消费者或批量处理，同时观察下游容量，避免扩容把数据库压垮。',
        scores: {
          relevance: 90,
          reliability: 85,
          coverage: 85,
          substantiation: 75,
          clarity: 85,
        },
        strength: '诊断顺序清楚，并考虑了无控制扩容对下游的影响。',
        gap: '缺少恢复目标、演练数据和分区扩容后的顺序边界。',
        action: '补充积压恢复时限、扩分区影响以及一次真实治理结果。',
        competency: '消息可靠性治理',
        risk: '',
      },
      {
        candidateAnswerText:
          '一次发布后消费延迟快速上涨，我作为当班负责人先暂停发布并把非核心任务切到降级队列，五分钟内确认影响范围。通过变更记录和分区耗时定位到序列化兼容问题，回滚后 Lag 在八分钟内恢复。复盘后补了兼容性测试、灰度门槛和消费延迟告警，后续演练验证了回滚流程。',
        scores: {
          relevance: 95,
          reliability: 90,
          coverage: 90,
          substantiation: 95,
          clarity: 90,
        },
        strength: '止损、定位、恢复、量化结果和复盘行动项形成完整证据链。',
        gap: '跨团队通知和业务侧影响确认过程可以更明确。',
        action: '补充信息同步节奏以及业务负责人确认恢复的验收标准。',
        competency: '线上故障治理',
        risk: '',
      },
      {
        candidateAnswerText:
          '多机房要先做数据复制，再通过 DNS 或网关切流，平时定期演练。可以先切少量读流量，确认没问题再逐步扩大；故障时切到备用机房。',
        scores: {
          relevance: 75,
          reliability: 65,
          coverage: 60,
          substantiation: 50,
          clarity: 70,
        },
        strength: '知道需要灰度迁移、流量调度和演练验证。',
        gap: '没有定义 RTO/RPO，也未处理写冲突、脑裂、依赖和回切。',
        action:
          '先确定容灾目标，再逐项说明数据、流量、依赖、切换门槛和回切验证。',
        competency: '多机房容灾设计',
        risk: '复杂系统设计的边界与故障模型不足',
      },
    ],
  },
];
