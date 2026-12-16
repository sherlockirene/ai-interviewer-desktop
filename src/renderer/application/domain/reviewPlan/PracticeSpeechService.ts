import type { PracticeSpeechDisplayModel } from 'renderer/application/domain/reviewPlan/practiceSpeechDisplayModel';
import { stopQuestionSpeech } from 'renderer/application/domain/speech/speechAudioFocus';
import type { PracticeAudioBinding } from 'shared/review-plan/types';
import {
  STT_LIVE_CAPABILITY_REQUIREMENT,
  type SttCapabilityRequirement,
  type SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
import type { SttProviderId } from 'shared/stt/types';
// 复习专用语音能力编排；底层 IO 由 preload facade 注入。
import type { CapturedAudioSegmentInput } from '../replay/audioBindings';

/** 复习语音服务的底层端口。 */
export interface PracticeSpeechServiceDeps {
  /** 中文：返回当前设置边界解析出的 STT 能力路由。 */
  getSttRoute: (
    /** 中文：复习业务可选的 STT Service 执行形态要求。 */
    requirement?: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  /** 当前复习输入设备。 */
  getSelectedDeviceId: () => string | null;
  /** 更新设置中的输入设备。 */
  setSelectedDeviceId: (deviceId: string | null) => void;
  /** 中文：枚举实际音频来源消费的浏览器输入设备。 */
  listAudioDevices: () => Promise<Array<{ deviceId: string; label: string }>>;
  /** 开启本次录音；调用方必须使用传入的冻结路由。 */
  startListening: (
    /** 中文：本次录音启动时冻结的完整 STT 路由。 */
    route: SttCapabilityRoute,
    /** 中文：本次录音的输入设备配置。 */
    config: { deviceId?: string }
  ) => Promise<void>;
  /** 停止持续 STT。 */
  stopListening: () => Promise<CapturedAudioSegmentInput | null | undefined>;
  /** 订阅归一化 STT 事件。 */
  onEvent: (
    listener: (event: { kind: string; text?: string }) => void
  ) => () => void;
  /** 订阅共享 STT 遥测，并返回本次录音的释放函数。 */
  subscribeTelemetry?: () => () => void;
  /** 使用当前能力转写已关闭的音频文件。 */
  transcribeAudio: (input: {
    storageRef: string;
    /** 中文：本次录音结束后提交文件时仍沿用的冻结路由。 */
    route: SttCapabilityRoute;
  }) => Promise<string>;
  /** 清空既有 sentence-window 捕获缓冲。 */
  clearWindowNow?: () => Promise<void>;
  /** 预览既有 sentence-window 捕获音频。 */
  previewWindowAudio?: (input: {
    /** 播放或暂停。 */
    mode: 'play' | 'pause';
    /** 可选预览起点。 */
    startSeconds?: number;
  }) => Promise<void>;
  /** 当前时间。 */
  now: () => number;
}

/** 累积录音提交结果。 */
export interface PracticeBufferedResult {
  /** 本次识别得到的回答文字。 */
  text: string;
  /** 可持久化到 Attempt 的音频证据。 */
  bindings: PracticeAudioBinding[];
}

/** 复习页可见但不一定持久化的实时转写事件。 */
export interface PracticeTranscriptEvent {
  /** partial 只用于草稿预览，final 才允许写入 Attempt。 */
  kind: 'partial' | 'final';
  /** 已由底层适配器归一化的文字。 */
  text: string;
}

/** 中文：复习录音封存时保存的 Provider 路由快照。 */
type BufferedPracticeSegment = {
  /** 中文：已经封存、可在稍后提交的音频片段。 */
  segment: CapturedAudioSegmentInput;
  /** 中文：片段录音开始时的 Provider。 */
  providerId: SttProviderId;
  /** 中文：片段录音开始时的来源、模型和选择身份。 */
  route: SttCapabilityRoute;
};

/** 对两种底层识别模式提供稳定的复习交互。 */
export class PracticeSpeechService {
  private providerId: SttProviderId | null = null;
  /** 中文：当前复习录音会话的路由快照，设置变化只影响下一次 start。 */
  private activeRoute: SttCapabilityRoute | null = null;
  /** 中文：当前复习录音会话的 Provider 快照，stop/提交不得重新读取设置。 */
  private activeProviderId: SttProviderId | null = null;
  private selectedDeviceId: string | null = null;
  private segments: BufferedPracticeSegment[] = [];
  private textListeners = new Set<(text: string) => void>();
  private transcriptListeners = new Set<
    (event: PracticeTranscriptEvent) => void
  >();
  private stopEvents: (() => void) | null = null;
  private stopTelemetry: (() => void) | null = null;

  constructor(private readonly deps: PracticeSpeechServiceDeps) {}

  /** 订阅已经归一化的实时或文件转写文字。 */
  public subscribeText(listener: (text: string) => void): () => void {
    this.textListeners.add(listener);
    return () => this.textListeners.delete(listener);
  }

  /** 订阅 partial/final 草稿状态；调用方必须只持久化 final。 */
  public subscribeTranscript(
    listener: (event: PracticeTranscriptEvent) => void
  ): () => void {
    this.transcriptListeners.add(listener);
    return () => this.transcriptListeners.delete(listener);
  }

  private emitText(text: string): void {
    const normalized = text.trim();
    if (!normalized) return;
    for (const listener of this.textListeners) listener(normalized);
  }

  private emitTranscript(event: PracticeTranscriptEvent): void {
    const text = event.text.trim();
    if (!text) return;
    for (const listener of this.transcriptListeners) {
      listener({ ...event, text });
    }
    if (event.kind === 'final') this.emitText(text);
  }

  /** 将底层采集事实转换为复习 Attempt 可持久化的音频证据。 */
  private toBinding(
    segment: CapturedAudioSegmentInput,
    transcriptionText?: string,
    /** 转写文字已经自动写入回答时的时间。 */
    transcriptionAppliedAt?: number,
    /** 中文：生成音频证据时使用的冻结 Provider。 */
    providerId = this.providerId
  ): PracticeAudioBinding {
    if (!providerId) throw new Error('practice_speech_unavailable');
    return {
      segmentId: segment.segmentId,
      storageRef: segment.storageRef,
      durationSec: segment.durationSec,
      effectiveSpeechSec: segment.effectiveSpeechSec,
      capturedAt: segment.capturedAt,
      boundAt: this.deps.now(),
      providerId,
      transcriptionText,
      transcriptionAppliedAt,
    };
  }

  /** 切换本次复习使用的输入设备，并同步设置真相源。 */
  public async selectDevice(deviceId: string): Promise<void> {
    this.selectedDeviceId = deviceId;
    this.deps.setSelectedDeviceId(deviceId);
  }

  public async detect(): Promise<PracticeSpeechDisplayModel> {
    const route = this.deps.getSttRoute(STT_LIVE_CAPABILITY_REQUIREMENT);
    this.providerId = route?.providerId ?? null;
    if (!this.activeProviderId) {
      this.activeRoute = null;
    }
    if (!route || !this.providerId) {
      return {
        mode: 'buffered_submit',
        availability: 'capability_unavailable',
        captureStatus: 'unavailable',
        recognitionStatus: 'idle',
        devices: [],
        statusMessage: '请先在设置中选择可用的语音识别能力。',
      };
    }
    /** 中文：选择层已经把本次服务模式冻结在 Route，业务不再查询 Provider 默认值。 */
    const sessionMode = route.mode;
    const mode =
      sessionMode === 'continuous_stream'
        ? 'continuous_session'
        : 'buffered_submit';
    let rawDevices: Array<{ deviceId: string; label: string }>;
    try {
      rawDevices = await this.deps.listAudioDevices();
    } catch {
      rawDevices = [];
    }
    const configured = this.deps.getSelectedDeviceId();
    this.selectedDeviceId = rawDevices.some(
      device => device.deviceId === configured
    )
      ? configured
      : (rawDevices[0]?.deviceId ?? null);
    if (this.selectedDeviceId !== configured) {
      this.deps.setSelectedDeviceId(this.selectedDeviceId);
    }
    return {
      mode,
      availability: rawDevices.length > 0 ? 'available' : 'device_missing',
      captureStatus: rawDevices.length > 0 ? 'idle' : 'unavailable',
      recognitionStatus: 'idle',
      devices: rawDevices.map(device => ({
        id: device.deviceId,
        label: device.label,
        selected: device.deviceId === this.selectedDeviceId,
      })),
      statusMessage: rawDevices.length > 0 ? undefined : '未检测到可用输入设备',
    };
  }

  public async start(): Promise<void> {
    const route = this.deps.getSttRoute(STT_LIVE_CAPABILITY_REQUIREMENT);
    if (!route || !this.selectedDeviceId) {
      throw new Error('practice_speech_unavailable');
    }
    stopQuestionSpeech();
    // 中文：只在真正开始录音时捕获一次路由，后续 stop/submit 不重新读取设置。
    this.activeRoute = route;
    this.activeProviderId = route.providerId;
    this.providerId = route.providerId;
    this.stopEvents?.();
    this.stopEvents = this.deps.onEvent(event => {
      if (
        route.mode === 'continuous_stream' &&
        (event.kind === 'partial' || event.kind === 'final') &&
        event.text
      ) {
        this.emitTranscript({ kind: event.kind, text: event.text });
      }
    });
    this.stopTelemetry?.();
    this.stopTelemetry = this.deps.subscribeTelemetry?.() ?? null;
    try {
      await this.deps.startListening(route, {
        deviceId: this.selectedDeviceId,
      });
    } catch (error) {
      this.stopEvents?.();
      this.stopEvents = null;
      this.stopTelemetry?.();
      this.stopTelemetry = null;
      this.activeRoute = null;
      this.activeProviderId = null;
      throw error;
    }
  }

  /** 停止当前采集；只保存音频证据，累积模式不会自动发起文件识别。 */
  public async stop(): Promise<PracticeBufferedResult> {
    const activeProviderId = this.activeProviderId ?? this.providerId;
    if (!activeProviderId) return { text: '', bindings: [] };
    const activeRoute = this.activeRoute;
    let segment: CapturedAudioSegmentInput | null | undefined;
    try {
      segment = await this.deps.stopListening();
    } finally {
      this.stopEvents?.();
      this.stopEvents = null;
      this.stopTelemetry?.();
      this.stopTelemetry = null;
      this.activeRoute = null;
      this.activeProviderId = null;
    }
    if (segment && activeRoute && activeRoute.mode !== 'continuous_stream') {
      this.segments.push({
        segment,
        providerId: activeProviderId,
        route: activeRoute,
      });
    }
    return {
      text: '',
      bindings: segment
        ? [this.toBinding(segment, undefined, undefined, activeProviderId)]
        : [],
    };
  }

  public async submitBuffered(): Promise<PracticeBufferedResult> {
    if (!this.providerId) throw new Error('practice_speech_unavailable');
    const bindings: PracticeAudioBinding[] = [];
    const texts: string[] = [];
    for (const buffered of this.segments) {
      const text = await this.deps.transcribeAudio({
        storageRef: buffered.segment.storageRef,
        route: buffered.route,
      });
      texts.push(text);
      bindings.push(
        this.toBinding(
          buffered.segment,
          text,
          this.deps.now(),
          buffered.providerId
        )
      );
    }
    const text = texts.filter(Boolean).join('\n');
    this.segments = [];
    return { text, bindings };
  }

  /** 清空当前未提交的累积音频与底层窗口。 */
  public async clearBuffered(): Promise<void> {
    this.segments = [];
    await this.deps.clearWindowNow?.();
  }

  /** 复用底层窗口音频预览。 */
  public async previewBuffered(input: {
    /** 播放或暂停。 */
    mode: 'play' | 'pause';
    /** 可选预览起点。 */
    startSeconds?: number;
  }): Promise<void> {
    await this.deps.previewWindowAudio?.(input);
  }
}
