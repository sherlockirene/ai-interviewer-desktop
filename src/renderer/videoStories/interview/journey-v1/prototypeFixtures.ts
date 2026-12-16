// 可交互原型基础 fixture：会话列表、主卡长答案（提词器素材）、两张历史
// 完成卡、双槽音频证据与音频设备列表。复盘类 fixture（v2 单卡/整轮）在
// prototypeReviewFixtures.ts，简历/岗位提取在 prototypeContextFixtures.ts。
import type {
  AudioBindingSegment,
  CardAudioBindings,
} from 'renderer/application/domain/replay/audioBindings';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import type { LocalAudioDeviceOption } from 'renderer/features/interview/ui/pendingQuestionPanel/LocalAudioCaptureControl';
import type { InterviewSession } from 'shared/interview-replay/types';

import { CARD_ID, QUESTION } from './realflowFixtures';

/** 原型统一时间基准（2025-01-01 08:00 后若干秒）。 */
export const CAPTURED_AT = 1735689640000;

export const PROTO_SESSION_ID = 'session-proto-1';

/** 原型主线会话：与宣传片主线一致的 Redis 缓存专题。 */
export const PROTO_SESSIONS: InterviewSession[] = [
  {
    id: PROTO_SESSION_ID,
    title: '后端一面 · Redis 缓存专题',
    description: '聚焦缓存一致性与高并发写路径',
    interviewer: '',
    startedAt: 1735689600000,
    endedAt: null,
    tags: ['backend', 'redis'],
    metadata: {},
  },
  {
    id: 'session-proto-2',
    title: '系统设计 · 订单幂等与削峰',
    description: '',
    interviewer: '',
    startedAt: 1735603200000,
    endedAt: 1735606800000,
    tags: [],
    metadata: {},
  },
  {
    id: 'session-proto-3',
    title: '行为面 · 项目深挖复盘',
    description: '',
    interviewer: '',
    startedAt: 1735516800000,
    endedAt: 1735520400000,
    tags: [],
    metadata: {},
  },
];

/** 主卡参考答案：篇幅按提词器滚动需求扩充。 */
export const PROTO_ANSWER = {
  summary:
    '写路径统一「先更新数据库，再删除缓存」，配合延迟双删与过期兜底；' +
    '强一致场景订阅 binlog 异步补偿，把不一致窗口压缩到毫秒级并保持可观测。',
  keyPoints: [
    'Cache Aside 为默认模式：读走缓存，未命中回源数据库并回填',
    '写请求先落库再删缓存，删除幂等，规避并发写覆盖出脏数据',
    '延迟双删：第一次删除后等待主从同步窗口，再执行第二次删除',
    '所有缓存键统一设置过期时间，删除失败也能在 TTL 内自愈',
    '强一致场景订阅 binlog 异步补偿删除，并监控删除失败率与补偿延迟',
  ],
  explanation:
    '核心矛盾在于「数据库与缓存的双写无法原子提交」，所以工程上不追求强' +
    '一致，而是把不一致窗口收敛到业务可接受的毫秒级。\n\n' +
    '读路径采用 Cache Aside：请求先查缓存，命中直接返回；未命中回源数据' +
    '库，并把结果回填缓存。回填时建议使用 SETNX 加短过期，防止并发回填' +
    '放大数据库压力。\n\n' +
    '写路径先更新数据库，再删除缓存，而不是更新缓存：删除是幂等操作，' +
    '天然规避并发写导致的旧值覆盖。极端场景下，读请求可能在删除之后、' +
    '事务可见之前回填旧值，因此引入延迟双删——第一次删除后等待一个略大' +
    '于主从同步延迟的窗口（例如 500ms），再执行第二次删除，清掉窗口内' +
    '被回填的脏值。\n\n' +
    '兜底与升级路径：所有缓存键统一设置过期时间，即使删除失败也能在 ' +
    'TTL 内自愈；对一致性要求更高的订单、库存等场景，订阅数据库 binlog' +
    '，由独立消费者异步补偿删除，并对删除失败率、补偿延迟做监控告警。' +
    '一旦补偿链路积压，可以临时调低 TTL 快速收敛。从默认路径到兜底再到' +
    '补偿，形成一套可验证、可回滚的一致性方案。',
};

/** 主卡参考答案 explanation 总长度；流式动画推进用。 */
export const PROTO_EXPLANATION_LENGTH = PROTO_ANSWER.explanation.length;

/** 主卡候选人实际回答。 */
export const CANDIDATE_ANSWER =
  '我会先更新数据库再删除缓存，并加一次延迟双删；读请求未命中时回源回填，' +
  '缓存统一设置过期时间兜底，极端场景订阅 binlog 做异步补偿。';

/** 历史卡 1：过期与淘汰策略。 */
export const PROTO_H1_CARD_ID = 'card-proto-h1';
export const PROTO_H1_QUESTION = 'Redis 的过期删除与内存淘汰策略如何配合使用？';
export const PROTO_H1_ANSWER = {
  summary:
    '过期删除负责「到期回收」，内存淘汰负责「超限止损」；按业务选 ' +
    'allkeys-lru 或 volatile 系列，并监控 evicted_keys 与命中率。',
  keyPoints: [
    '惰性删除 + 定期采样删除互补，避免集中回收阻塞主线程',
    '内存达到 maxmemory 后按淘汰策略止损，与过期机制独立生效',
    '纯缓存业务选 allkeys-lru；混合存储选 volatile-lru/ttl',
  ],
  explanation:
    '过期删除解决「键到期后何时回收」，惰性删除在访问时判断，定期任务' +
    '按采样批量清理。内存淘汰解决「内存超限时舍弃谁」，只有设置了 ' +
    'maxmemory 才会触发。两者叠加时先看过期，再按策略淘汰；线上应长期' +
    '监控 evicted_keys 突增，它通常意味着容量或 TTL 设计出了问题。',
};
export const PROTO_H1_CANDIDATE_ANSWER =
  '我讲了惰性删除和定期删除两种机制，也提到 maxmemory 之后按 LRU 淘汰，' +
  '但 volatile 与 allkeys 系列的选型差异没有展开。';

/** 历史卡 2：分布式锁。 */
export const PROTO_H2_CARD_ID = 'card-proto-h2';
export const PROTO_H2_QUESTION = '如何用 Redis 实现一个可靠的分布式锁？';
export const PROTO_H2_ANSWER = {
  summary:
    'SET NX PX 原子加锁 + 唯一持有者标识 + Lua 原子释放；长任务用看门狗' +
    '续期，跨机房强一致场景改用共识组件。',
  keyPoints: [
    '加锁必须 SET key value NX PX 一条命令完成，值放持有者唯一标识',
    '释放用 Lua 校验标识后删除，防止误删他人锁',
    '业务超时用看门狗续期；RedLock 争议大，强一致换 etcd/ZooKeeper',
  ],
  explanation:
    '关键是三个原子性：加锁原子（NX+PX 一步完成）、释放原子（Lua 校验' +
    '再删）、续期原子（看门狗在过期前延长 TTL）。单实例锁在主从切换时' +
    '可能丢失，RedLock 的时钟假设存在争议，因此对正确性要求高的场景应' +
    '把锁迁移到基于共识协议的组件上。',
};
export const PROTO_H2_CANDIDATE_ANSWER =
  '我回答了 SETNX 加过期时间和 Lua 脚本释放，也提到了续期问题，但 ' +
  'RedLock 的争议点和适用边界没有说清楚。';

/** 远端（面试官）音频设备：QuickControls 下拉选择。 */
export const PROTO_REMOTE_DEVICES = [
  { id: 'macbook-mic', label: 'MacBook Pro 麦克风' },
  { id: 'blackhole-2ch', label: '面试官音频（BlackHole 2ch）' },
];
export const PROTO_DEFAULT_REMOTE_DEVICE_ID = 'macbook-mic';
export const PROTO_TARGET_REMOTE_DEVICE_ID = 'blackhole-2ch';

/** 本机（面试者）音频设备：pending 区域选择。 */
export const PROTO_LOCAL_DEVICES: LocalAudioDeviceOption[] = [
  { deviceId: 'built-in-mic', label: '内建麦克风' },
  { deviceId: 'airpods-pro', label: '本地麦克风（AirPods Pro）' },
];
export const PROTO_TARGET_LOCAL_DEVICE_ID = 'airpods-pro';

/** 构造一段处理完成、可播放、带转写文本的音频证据。 */
export const buildSegment = (input: {
  segmentId: string;
  audioParty: 'remote' | 'local';
  semanticRole: 'question_source' | 'candidate_answer_source';
  durationSec: number;
  effectiveSpeechSec: number;
  text: string;
  capturedAt?: number;
}): AudioBindingSegment => {
  const capturedAt = input.capturedAt ?? CAPTURED_AT;
  return {
    segmentId: input.segmentId,
    audioParty: input.audioParty,
    semanticRole: input.semanticRole,
    durationSec: input.durationSec,
    effectiveSpeechSec: input.effectiveSpeechSec,
    removedSilenceMs: Math.round(
      (input.durationSec - input.effectiveSpeechSec) * 1000
    ),
    speechSegmentsCount: 2,
    vadEngine: 'silero',
    compactEnabled: true,
    outputKind: 'compact',
    processingVersion: 2,
    processingState: {
      status: 'ready',
      version: 2,
      completedAt: capturedAt + 2000,
    },
    storageRef: `replay-audio/${PROTO_SESSION_ID}/${input.segmentId}.webm`,
    capturedAt,
    boundAt: capturedAt + 1000,
    captureConfig: { sampleRate: 16000, channels: 1 },
    transcription: {
      status: 'ready',
      providerId: 'macos',
      text: input.text,
      completedAt: capturedAt + 4000,
    },
  };
};

/** 主卡问题音频片段。 */
export const PROTO_QUESTION_SEGMENT = buildSegment({
  segmentId: 'seg-proto-question-1',
  audioParty: 'remote',
  semanticRole: 'question_source',
  durationSec: 14.2,
  effectiveSpeechSec: 11.6,
  text: QUESTION,
});

/** 主卡回答音频片段：候选人本机采集。 */
export const PROTO_ANSWER_SEGMENT = buildSegment({
  segmentId: 'seg-proto-answer-1',
  audioParty: 'local',
  semanticRole: 'candidate_answer_source',
  durationSec: 46.8,
  effectiveSpeechSec: 39.4,
  text: CANDIDATE_ANSWER,
});

/** 主卡完整双槽音频证据。 */
export const PROTO_MAIN_BINDINGS_FULL: CardAudioBindings = {
  questionSource: [PROTO_QUESTION_SEGMENT],
  candidateAnswerSource: [PROTO_ANSWER_SEGMENT],
};

/** 主卡流式阶段仅有问题音频（回答尚未发生）。 */
export const PROTO_MAIN_BINDINGS_QUESTION_ONLY: CardAudioBindings = {
  questionSource: [PROTO_QUESTION_SEGMENT],
  candidateAnswerSource: [],
};

/** 历史卡 1 双槽音频证据。 */
export const PROTO_H1_BINDINGS: CardAudioBindings = {
  questionSource: [
    buildSegment({
      segmentId: 'seg-proto-h1-question',
      audioParty: 'remote',
      semanticRole: 'question_source',
      durationSec: 11.4,
      effectiveSpeechSec: 9.2,
      text: PROTO_H1_QUESTION,
      capturedAt: CAPTURED_AT - 720000,
    }),
  ],
  candidateAnswerSource: [
    buildSegment({
      segmentId: 'seg-proto-h1-answer',
      audioParty: 'local',
      semanticRole: 'candidate_answer_source',
      durationSec: 38.6,
      effectiveSpeechSec: 31.8,
      text: PROTO_H1_CANDIDATE_ANSWER,
      capturedAt: CAPTURED_AT - 700000,
    }),
  ],
};

/** 历史卡 2 双槽音频证据。 */
export const PROTO_H2_BINDINGS: CardAudioBindings = {
  questionSource: [
    buildSegment({
      segmentId: 'seg-proto-h2-question',
      audioParty: 'remote',
      semanticRole: 'question_source',
      durationSec: 9.8,
      effectiveSpeechSec: 8.1,
      text: PROTO_H2_QUESTION,
      capturedAt: CAPTURED_AT - 420000,
    }),
  ],
  candidateAnswerSource: [
    buildSegment({
      segmentId: 'seg-proto-h2-answer',
      audioParty: 'local',
      semanticRole: 'candidate_answer_source',
      durationSec: 52.3,
      effectiveSpeechSec: 44.7,
      text: PROTO_H2_CANDIDATE_ANSWER,
      capturedAt: CAPTURED_AT - 400000,
    }),
  ],
};

/** 完成态 AI 轨道：主卡长答案。 */
export const buildProtoCompletedAi = (): InterviewViewState['ai'] => ({
  status: 'completed',
  generation: 1,
  question: QUESTION,
  cardId: CARD_ID,
  answer: PROTO_ANSWER,
  performance: {
    totalDurationMs: 5200,
    firstTokenLatencyMs: 480,
    streamDeltaCount: 96,
    streamFallbackOccurred: false,
  },
});

/** 流式中 AI 轨道：summary/keyPoints 已完成，explanation 按长度推进。 */
export const buildProtoStreamingAi = (
  explanationLength: number
): InterviewViewState['ai'] => {
  const partialAnswer = {
    summary: PROTO_ANSWER.summary,
    keyPoints: PROTO_ANSWER.keyPoints,
    explanation: PROTO_ANSWER.explanation.slice(0, explanationLength),
    fieldStatus: {
      summary: 'done',
      keyPoints: 'done',
      explanation: 'streaming',
    },
  } as const;
  return {
    status: 'streaming',
    generation: 1,
    question: QUESTION,
    cardId: CARD_ID,
    partialAnswer,
    stream: {
      phase: 'streaming',
      partialAnswer,
      deltaCount: Math.max(1, Math.floor(explanationLength / 8)),
      // firstDeltaAt 为相对毫秒（UI 渲染“首字延迟 Xms”）。
      firstDeltaAt: 480,
      lastDeltaAt: 480 + explanationLength * 4,
    },
  };
};

/** 分部件流式子段：状态机 pending → streaming → done，fraction 0–1。 */
export type AiFieldRunEntry = {
  status: 'pending' | 'streaming' | 'done';
  fraction: number;
};

/** QA 卡三部件（summary/keyPoints/explanation）各自的流式进度计划。 */
export type AiFieldRun = {
  summary: AiFieldRunEntry;
  keyPoints: AiFieldRunEntry;
  explanation: AiFieldRunEntry;
};

/** 按子段进度换算部分文本：pending 为空串，streaming/done 按比例截取。 */
const sliceByRun = (text: string, run: AiFieldRunEntry): string =>
  run.status === 'pending'
    ? ''
    : text.slice(0, Math.round(run.fraction * text.length));

/**
 * 分部件流式 AI 轨道：summary/keyPoints/explanation 按各自 status+fraction
 * 依次生成（宣传片帧驱动全过程可见）；与 buildProtoStreamingAi 的差别是
 * 三部件都有 pending/streaming/done 完整生命周期。
 */
export const buildProtoStreamingAiFields = (
  run: AiFieldRun
): InterviewViewState['ai'] => {
  const keyPointCount =
    run.keyPoints.status === 'pending'
      ? 0
      : Math.round(run.keyPoints.fraction * PROTO_ANSWER.keyPoints.length);
  const explanation = sliceByRun(PROTO_ANSWER.explanation, run.explanation);
  const partialAnswer = {
    summary: sliceByRun(PROTO_ANSWER.summary, run.summary),
    keyPoints: PROTO_ANSWER.keyPoints.slice(0, keyPointCount),
    explanation,
    fieldStatus: {
      summary: run.summary.status,
      keyPoints: run.keyPoints.status,
      explanation: run.explanation.status,
    },
  };
  return {
    status: 'streaming',
    generation: 1,
    question: QUESTION,
    cardId: CARD_ID,
    partialAnswer,
    stream: {
      phase: 'streaming',
      partialAnswer,
      deltaCount: Math.max(1, Math.floor(explanation.length / 8)),
      firstDeltaAt: 480,
      lastDeltaAt: 480 + explanation.length * 4,
    },
  };
};
