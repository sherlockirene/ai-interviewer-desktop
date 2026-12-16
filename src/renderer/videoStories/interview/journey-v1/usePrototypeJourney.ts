// 可交互原型旅程状态机 hook：12 阶段 applyPhase 预设、定时器动画
// （提取请求态 / STT 打字 / AI 流式 / 复盘请求态 / 整轮进度 / 音频播放）
// 与 InterviewViewState 构造。仅供 MainScreenPrototype story 使用。
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CardViewModel,
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type {
  SessionReviewProgress,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import type { SessionReviewMetadata } from 'renderer/application/domain/replay/review/types';

import { JOURNEY_PHASES, type JourneyPhase } from './journeyPhases';
import {
  type AiFieldRun,
  CANDIDATE_ANSWER,
  CAPTURED_AT,
  PROTO_ANSWER,
  PROTO_DEFAULT_REMOTE_DEVICE_ID,
  PROTO_EXPLANATION_LENGTH,
  PROTO_H1_ANSWER,
  PROTO_H1_BINDINGS,
  PROTO_H1_CANDIDATE_ANSWER,
  PROTO_H1_CARD_ID,
  PROTO_H1_QUESTION,
  PROTO_H2_ANSWER,
  PROTO_H2_BINDINGS,
  PROTO_H2_CANDIDATE_ANSWER,
  PROTO_H2_CARD_ID,
  PROTO_H2_QUESTION,
  PROTO_MAIN_BINDINGS_FULL,
  PROTO_MAIN_BINDINGS_QUESTION_ONLY,
  PROTO_TARGET_LOCAL_DEVICE_ID,
  PROTO_TARGET_REMOTE_DEVICE_ID,
  buildProtoCompletedAi,
  buildProtoStreamingAi,
  buildProtoStreamingAiFields,
} from './prototypeFixtures';
import {
  PROTO_CARD_REVIEW_GENERATING,
  PROTO_H1_CARD_REVIEW,
  PROTO_H2_CARD_REVIEW,
  PROTO_MAIN_CARD_REVIEW,
  PROTO_SESSION_REVIEW_GENERATING,
  PROTO_SESSION_REVIEW_V2,
} from './prototypeReviewFixtures';
import { CARD_ID, QUESTION } from './realflowFixtures';

// 分部件流式计划类型：定义在 fixtures（换算函数同侧），此处转出口给
// 宣传片导演层与测试统一从旅程状态机模块引用。
export type { AiFieldRun, AiFieldRunEntry } from './prototypeFixtures';

export { JOURNEY_PHASES } from './journeyPhases';
export type { JourneyPhase } from './journeyPhases';

const phaseIndex = (phase: JourneyPhase): number =>
  JOURNEY_PHASES.indexOf(phase);

/** 假电平循环序列：模拟说话时的音量起伏（0–1）。 */
const STT_LEVEL_PATTERN = [0.35, 0.62, 0.48, 0.8, 0.55, 0.3, 0.7, 0.44];

type ExtractRun = {
  status: 'idle' | 'loading' | 'done';
};

type SessionRun = {
  status: 'idle' | 'generating' | 'ready';
  progress?: SessionReviewProgress;
};

type PlaybackState = {
  segmentId: string;
  status: 'playing' | 'paused';
  progress: number;
} | null;

export type JourneyState = {
  phase: JourneyPhase;
  /** STT 打字动画文本，仅 listening 阶段推进。 */
  typedText: string;
  /** AI explanation 流式长度，仅 streaming 阶段推进。 */
  aiStreamLen: number;
  /**
   * 分部件流式计划（宣传片帧驱动）：提供时 summary/keyPoints/explanation
   * 按各自 status+fraction 依次生成；缺省走 aiStreamLen 旧行为。
   */
  aiFieldRun?: AiFieldRun;
  resumeRun: ExtractRun;
  jobRun: ExtractRun;
  remoteDeviceId: string;
  localEnabled: boolean;
  localDeviceId: string | null;
  activeCardId: string | null;
  candidateAnswer: string | null;
  cardReviewState: 'none' | 'generating' | 'ready';
  sessionRun: SessionRun;
  playback: PlaybackState;
  /** 己方人声脉冲：候选人作答窗口内间歇为 true，模拟检测到音频输入。 */
  localVoicePulse: boolean;
  quickControlsCollapsed: boolean;
  contextCollapsed: boolean;
  /** 仅 details 阶段受控展开「展开更多」结构化详情区。 */
  structuredDetailsExpanded: boolean;
  /** 受控展开 QuickControls 的 remote 设备下拉（定格 story/宣传片用）。 */
  remoteSelectOpen: boolean;
  /** 受控强制显示 pending 区 local 设备浮层。 */
  localPanelOpen: boolean;
  /** 受控展开 local 设备下拉。 */
  localSelectOpen: boolean;
  /** STT 收音电平（0–1），驱动 pending 区开头的小麦克风电平条。 */
  sttLevel: number;
  /**
   * 受控整轮结果弹框（透传 InterviewReplayDetail）：undefined 保持 story
   * 内部自动行为；宣传片帧驱动时由时间轴给 'ready' / null 确定性控制。
   */
  reviewOutcome?: 'ready' | 'error' | null;
};

/** 按目标阶段生成完整预设状态；直落任意阶段可用，可叠加定格覆盖。 */
export const buildPhaseState = (
  next: JourneyPhase,
  overrides?: Partial<JourneyState>
): JourneyState => {
  const at = (target: JourneyPhase): boolean =>
    phaseIndex(next) >= phaseIndex(target);
  return {
    phase: next,
    typedText: next === 'listening' ? '' : QUESTION,
    aiStreamLen: next === 'streaming' ? 0 : PROTO_EXPLANATION_LENGTH,
    resumeRun: at('resume')
      ? next === 'resume'
        ? { status: 'loading' }
        : { status: 'done' }
      : { status: 'idle' },
    jobRun: at('job')
      ? next === 'job'
        ? { status: 'loading' }
        : { status: 'done' }
      : { status: 'idle' },
    remoteDeviceId: at('listening')
      ? PROTO_TARGET_REMOTE_DEVICE_ID
      : PROTO_DEFAULT_REMOTE_DEVICE_ID,
    localEnabled: at('listening'),
    localDeviceId: at('listening') ? PROTO_TARGET_LOCAL_DEVICE_ID : null,
    activeCardId: at('streaming')
      ? CARD_ID
      : at('session')
        ? PROTO_H1_CARD_ID
        : null,
    candidateAnswer: at('answered') ? CANDIDATE_ANSWER : null,
    cardReviewState:
      next === 'cardReview'
        ? 'generating'
        : at('sessionReview')
          ? 'ready'
          : 'none',
    sessionRun:
      next === 'sessionReview' ? { status: 'ready' } : { status: 'idle' },
    playback: null,
    localVoicePulse: next === 'completed' || next === 'answered',
    quickControlsCollapsed: next !== 'devices',
    contextCollapsed: at('listening'),
    structuredDetailsExpanded: next === 'details',
    remoteSelectOpen: false,
    localPanelOpen: false,
    localSelectOpen: false,
    // capturing（listening 起）默认非零电平，定格帧也能看到电平条。
    sttLevel: at('listening') ? 0.55 : 0,
    ...overrides,
  };
};

/**
 * 整轮复盘进度剧本：延迟毫秒 → 进度快照。三阶段（缺失文本补齐 →
 * 逐卡处理 → 整轮汇总）都有可见时长，供全局弹框完整展示。
 */
const SESSION_PROGRESS_STEPS: Array<[number, SessionReviewProgress]> = [
  [
    1400,
    {
      phase: 'transcribing_audio',
      completed: 1,
      total: 3,
      currentCardIndex: 2,
      currentSegmentIndex: 1,
      currentSegmentTotal: 2,
    },
  ],
  [
    2800,
    {
      phase: 'transcribing_audio',
      completed: 2,
      total: 3,
      currentCardIndex: 3,
      currentSegmentIndex: 2,
      currentSegmentTotal: 2,
    },
  ],
  [
    4200,
    { phase: 'reviewing_cards', completed: 0, total: 3, currentCardIndex: 1 },
  ],
  [
    5400,
    { phase: 'reviewing_cards', completed: 1, total: 3, currentCardIndex: 2 },
  ],
  [
    6600,
    { phase: 'reviewing_cards', completed: 2, total: 3, currentCardIndex: 3 },
  ],
  [7800, { phase: 'generating_session', completed: 3, total: 3 }],
];

/** 剧本结束后直落 v2 报告的时刻（毫秒）。 */
const SESSION_REVIEW_DONE_AT_MS = 9600;

/** 三阶段定格快照：直落 story 停在某个复盘阶段，便于逐帧展示全局弹框。 */
const FROZEN_SESSION_PROGRESS: Record<
  SessionReviewProgressPhase,
  SessionReviewProgress
> = {
  transcribing_audio: {
    phase: 'transcribing_audio',
    completed: 1,
    total: 3,
    currentCardIndex: 2,
    currentSegmentIndex: 1,
    currentSegmentTotal: 2,
  },
  reviewing_cards: {
    phase: 'reviewing_cards',
    completed: 1,
    total: 3,
    currentCardIndex: 2,
  },
  generating_session: {
    phase: 'generating_session',
    completed: 3,
    total: 3,
  },
};

/**
 * 纯函数：由旅程状态构造整页 InterviewViewState。story（useMemo）与宣传片
 * （帧驱动）共用同一份构造逻辑，保证像素级一致的单一事实来源。
 */
export const buildJourneyViewState = (
  state: JourneyState,
  /** 整轮复盘 Ready 契约覆盖（E03 等后续片做「前后对比」时传入）。 */
  sessionReviewOverride?: SessionReviewMetadata
): InterviewViewState => {
  const at = (target: JourneyPhase): boolean =>
    phaseIndex(state.phase) >= phaseIndex(target);

  const historyCards: CardViewModel[] = [
    {
      cardId: PROTO_H1_CARD_ID,
      questionText: PROTO_H1_QUESTION,
      answer: PROTO_H1_ANSWER,
      answerStatus: 'done',
      candidateAnswerText: PROTO_H1_CANDIDATE_ANSWER,
      review: PROTO_H1_CARD_REVIEW,
      audioBindings: PROTO_H1_BINDINGS,
      isActive: state.activeCardId === PROTO_H1_CARD_ID,
    },
    {
      cardId: PROTO_H2_CARD_ID,
      questionText: PROTO_H2_QUESTION,
      answer: PROTO_H2_ANSWER,
      answerStatus: 'done',
      candidateAnswerText: PROTO_H2_CANDIDATE_ANSWER,
      review: PROTO_H2_CARD_REVIEW,
      audioBindings: PROTO_H2_BINDINGS,
      isActive: state.activeCardId === PROTO_H2_CARD_ID,
    },
  ];

  // 流式 AI 轨道先行计算：ai.stream 与主卡 answer 共用同一份 partialAnswer
  // （对齐真实产品流式快照 answerStatus:'partial' 契约）。提词器/聚焦视图
  // 只读卡片 answer 字段，流式阶段不给主卡镜像内容会退化成空骨架。
  const streamingAi =
    state.phase === 'streaming'
      ? state.aiFieldRun
        ? buildProtoStreamingAiFields(state.aiFieldRun)
        : buildProtoStreamingAi(state.aiStreamLen)
      : null;
  const streamingPartialAnswer =
    streamingAi?.status === 'streaming' ? streamingAi.partialAnswer : undefined;

  const mainCard: CardViewModel = {
    cardId: CARD_ID,
    questionText: QUESTION,
    isActive: state.activeCardId === CARD_ID,
    audioBindings: at('answered')
      ? PROTO_MAIN_BINDINGS_FULL
      : PROTO_MAIN_BINDINGS_QUESTION_ONLY,
    ...(at('completed')
      ? {
          answer: PROTO_ANSWER,
          answerStatus: 'done' as const,
          provider: { id: 'aliyun', displayName: '阿里云百炼' },
          model: 'qwen-max',
          performance: {
            totalDurationMs: 5200,
            firstTokenLatencyMs: 480,
            streamDeltaCount: 96,
            streamFallbackOccurred: false,
          },
        }
      : streamingPartialAnswer
        ? {
            answer: {
              summary: streamingPartialAnswer.summary,
              keyPoints: streamingPartialAnswer.keyPoints,
              explanation: streamingPartialAnswer.explanation,
            },
            answerStatus: 'partial' as const,
          }
        : {}),
    ...(at('answered') && state.candidateAnswer
      ? { candidateAnswerText: state.candidateAnswer }
      : {}),
    ...(state.cardReviewState === 'generating'
      ? { review: PROTO_CARD_REVIEW_GENERATING }
      : state.cardReviewState === 'ready'
        ? { review: PROTO_MAIN_CARD_REVIEW }
        : {}),
  };

  const all = at('streaming') ? [mainCard, ...historyCards] : historyCards;

  return {
    status:
      state.phase === 'streaming'
        ? 'awaiting_ai'
        : at('completed')
          ? 'generated'
          : at('listening')
            ? 'capturing'
            : 'idle',
    stt: at('listening')
      ? {
          status: 'listening',
          ...(state.phase === 'listening'
            ? { partialText: state.typedText }
            : {}),
          ...(state.phase === 'confirmed' ? { finalText: QUESTION } : {}),
        }
      : { status: 'idle' },
    ai:
      streamingAi ??
      (at('completed') ? buildProtoCompletedAi() : { status: 'idle' }),
    ...(state.phase === 'confirmed'
      ? {
          pendingQuestion: {
            text: QUESTION,
            source: 'stt' as const,
            timestamp: CAPTURED_AT,
          },
        }
      : {}),
    ...(state.sessionRun.status === 'ready'
      ? { sessionReview: sessionReviewOverride ?? PROTO_SESSION_REVIEW_V2 }
      : state.sessionRun.status === 'generating'
        ? { sessionReview: PROTO_SESSION_REVIEW_GENERATING }
        : {}),
    ...(at('session')
      ? {
          cards: {
            all,
            activeCardId: state.activeCardId,
            totalCount: all.length,
            hasMore: false,
          },
        }
      : {}),
  };
};

/** 可交互原型旅程状态机；返回 viewState 与全部接线回调。 */
export const usePrototypeJourney = (
  initialPhase: JourneyPhase = 'home',
  /** 定格某个整轮复盘阶段：进入即挂起 generating 弹框，不再自动推进。 */
  frozenReviewPhase?: SessionReviewProgressPhase,
  /** 初始状态覆盖：定格 story 强制展开下拉/浮层等受控 UI。 */
  initialOverrides?: Partial<JourneyState>
) => {
  const [state, setState] = useState<JourneyState>(() => {
    const base = buildPhaseState(initialPhase, initialOverrides);
    if (!frozenReviewPhase) return base;
    return {
      ...base,
      sessionRun: {
        status: 'generating',
        progress: FROZEN_SESSION_PROGRESS[frozenReviewPhase],
      },
    };
  });

  const applyPhase = useCallback((next: JourneyPhase) => {
    setState(buildPhaseState(next));
  }, []);

  // STT 打字动画：60ms 一字；完成后 500ms 进入 confirmed。
  useEffect(() => {
    if (state.phase !== 'listening') return;
    if (state.typedText.length < QUESTION.length) {
      const timer = window.setTimeout(() => {
        setState(prev =>
          prev.phase === 'listening'
            ? {
                ...prev,
                typedText: QUESTION.slice(0, prev.typedText.length + 1),
              }
            : prev
        );
      }, 60);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => applyPhase('confirmed'), 500);
    return () => window.clearTimeout(timer);
  }, [state.phase, state.typedText, applyPhase]);

  // STT 收音假电平：capturing（listening 起）阶段循环跳动，
  // 驱动 pending 区开头的小麦克风电平条。
  useEffect(() => {
    if (phaseIndex(state.phase) < phaseIndex('listening')) return;
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      setState(prev =>
        phaseIndex(prev.phase) >= phaseIndex('listening')
          ? {
              ...prev,
              sttLevel:
                STT_LEVEL_PATTERN[step % STT_LEVEL_PATTERN.length] ?? 0.5,
            }
          : prev
      );
    }, 160);
    return () => window.clearInterval(timer);
  }, [state.phase]);

  // AI 流式动画：40ms 推进 7 字符；完成后进入 completed。
  useEffect(() => {
    if (state.phase !== 'streaming') return;
    if (state.aiStreamLen >= PROTO_EXPLANATION_LENGTH) {
      const timer = window.setTimeout(() => applyPhase('completed'), 400);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      setState(prev =>
        prev.phase === 'streaming'
          ? { ...prev, aiStreamLen: prev.aiStreamLen + 7 }
          : prev
      );
    }, 40);
    return () => window.clearTimeout(timer);
  }, [state.phase, state.aiStreamLen, applyPhase]);

  // 单卡复盘请求态：2400ms 后落到 ready。
  useEffect(() => {
    if (state.cardReviewState !== 'generating') return;
    const timer = window.setTimeout(() => {
      setState(prev =>
        prev.cardReviewState === 'generating'
          ? { ...prev, cardReviewState: 'ready' }
          : prev
      );
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [state.cardReviewState]);

  // 整轮复盘进度剧本；结束时直接落 sessionReview（保留 generating→ready
  // 边沿，让详情页弹出结果确认框）。定格 story 不推进，停在指定阶段。
  useEffect(() => {
    if (state.sessionRun.status !== 'generating') return;
    if (frozenReviewPhase) return;
    const timers = SESSION_PROGRESS_STEPS.map(([delay, progress]) =>
      window.setTimeout(() => {
        setState(prev =>
          prev.sessionRun.status === 'generating'
            ? { ...prev, sessionRun: { status: 'generating', progress } }
            : prev
        );
      }, delay)
    );
    timers.push(
      window.setTimeout(() => {
        setState(prev =>
          prev.sessionRun.status === 'generating'
            ? {
                ...prev,
                phase: 'sessionReview',
                cardReviewState: 'ready',
                sessionRun: { status: 'ready' },
              }
            : prev
        );
      }, SESSION_REVIEW_DONE_AT_MS)
    );
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [state.sessionRun.status, frozenReviewPhase]);

  // 己方人声脉冲：候选人作答窗口（completed/answered）内每 900ms
  // 翻转一次，令 pending 区 local 状态在"捕获中/检测到音频输入"间变化。
  useEffect(() => {
    if (state.phase !== 'completed' && state.phase !== 'answered') return;
    const timer = window.setInterval(() => {
      setState(prev =>
        prev.phase === 'completed' || prev.phase === 'answered'
          ? { ...prev, localVoicePulse: !prev.localVoicePulse }
          : prev
      );
    }, 900);
    return () => window.clearInterval(timer);
  }, [state.phase]);

  // 音频播放动画：250ms 推进 4%，播完归位。
  useEffect(() => {
    if (state.playback?.status !== 'playing') return;
    const timer = window.setInterval(() => {
      setState(prev => {
        if (prev.playback?.status !== 'playing') return prev;
        const progress = prev.playback.progress + 0.04;
        if (progress >= 1) return { ...prev, playback: null };
        return { ...prev, playback: { ...prev.playback, progress } };
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [state.playback?.status]);

  const onSubmitResumeExtract = useCallback(
    () => applyPhase('resume'),
    [applyPhase]
  );
  const onSubmitJobExtract = useCallback(() => applyPhase('job'), [applyPhase]);
  const onToggleStt = useCallback(() => applyPhase('listening'), [applyPhase]);
  const onGetAnswer = useCallback(() => applyPhase('streaming'), [applyPhase]);

  /** 候选人回答录入：completed 阶段提交后进入 answered。 */
  const onUpdateCandidateAnswer = useCallback(
    (_cardId: string, text: string) => {
      setState(prev => ({
        ...prev,
        candidateAnswer: text,
        phase: prev.phase === 'completed' ? 'answered' : prev.phase,
      }));
    },
    []
  );

  /** 详情页动作消化：播放/暂停、单卡复盘、选卡。 */
  const handleOverlayAction = useCallback((action: InterviewUserAction) => {
    switch (action.type) {
      case 'PLAY_AUDIO_BINDING':
        setState(prev => ({
          ...prev,
          playback: {
            segmentId: action.segment.segmentId,
            status: 'playing',
            progress:
              prev.playback?.segmentId === action.segment.segmentId
                ? prev.playback.progress
                : 0,
          },
        }));
        break;
      case 'PAUSE_AUDIO_BINDING':
        setState(prev =>
          prev.playback?.segmentId === action.segment.segmentId
            ? { ...prev, playback: { ...prev.playback, status: 'paused' } }
            : prev
        );
        break;
      case 'GENERATE_CARD_REVIEW':
        setState(prev => ({
          ...prev,
          cardReviewState: 'generating',
          phase: 'cardReview',
          localVoicePulse: false,
        }));
        break;
      case 'CANCEL_CARD_REVIEW':
        setState(prev => ({ ...prev, cardReviewState: 'none' }));
        break;
      case 'SELECT_CARD':
        setState(prev => ({ ...prev, activeCardId: action.cardId }));
        break;
      default:
        break;
    }
  }, []);

  const onGenerateSessionReview = useCallback(() => {
    setState(prev => ({
      ...prev,
      sessionRun: {
        status: 'generating',
        progress: {
          phase: 'transcribing_audio',
          completed: 0,
          total: 3,
          currentCardIndex: 1,
          currentSegmentIndex: 1,
          currentSegmentTotal: 2,
        },
      },
    }));
  }, []);

  const onCancelReviewGeneration = useCallback(() => {
    setState(prev => ({ ...prev, sessionRun: { status: 'idle' } }));
  }, []);

  const onRemoteDeviceSelect = useCallback((deviceId: string) => {
    setState(prev => ({ ...prev, remoteDeviceId: deviceId }));
  }, []);
  const onLocalEnabledChange = useCallback((enabled: boolean) => {
    setState(prev => ({
      ...prev,
      localEnabled: enabled,
      localDeviceId: enabled ? PROTO_TARGET_LOCAL_DEVICE_ID : null,
    }));
  }, []);
  const onLocalDeviceChange = useCallback((deviceId: string) => {
    setState(prev => ({ ...prev, localDeviceId: deviceId }));
  }, []);
  const onQuickControlsCollapsedChange = useCallback((collapsed: boolean) => {
    setState(prev => ({ ...prev, quickControlsCollapsed: collapsed }));
  }, []);
  const onContextCollapsedChange = useCallback((collapsed: boolean) => {
    setState(prev => ({ ...prev, contextCollapsed: collapsed }));
  }, []);

  /** 当前阶段是否已到达目标阶段。 */
  const phaseAtLeast = useCallback(
    (target: JourneyPhase) => phaseIndex(state.phase) >= phaseIndex(target),
    [state.phase]
  );

  const viewState = useMemo<InterviewViewState>(
    () => buildJourneyViewState(state),
    [state]
  );

  return {
    state,
    viewState,
    applyPhase,
    phaseAtLeast,
    onSubmitResumeExtract,
    onSubmitJobExtract,
    onToggleStt,
    onGetAnswer,
    onUpdateCandidateAnswer,
    handleOverlayAction,
    onGenerateSessionReview,
    onCancelReviewGeneration,
    onRemoteDeviceSelect,
    onLocalEnabledChange,
    onLocalDeviceChange,
    onQuickControlsCollapsedChange,
    onContextCollapsedChange,
  };
};

/**
 * 旅程交互回调集合：story 由 usePrototypeJourney 提供，宣传片帧驱动无交互时
 * 全部传 noop。展示组件 MainScreenJourneyView 仅依赖这些回调，不触碰状态机。
 */
export type JourneyActions = Pick<
  ReturnType<typeof usePrototypeJourney>,
  | 'onSubmitResumeExtract'
  | 'onSubmitJobExtract'
  | 'onToggleStt'
  | 'onGetAnswer'
  | 'onUpdateCandidateAnswer'
  | 'handleOverlayAction'
  | 'onGenerateSessionReview'
  | 'onCancelReviewGeneration'
  | 'onRemoteDeviceSelect'
  | 'onLocalEnabledChange'
  | 'onLocalDeviceChange'
  | 'onQuickControlsCollapsedChange'
  | 'onContextCollapsedChange'
>;
