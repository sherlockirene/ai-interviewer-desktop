import type { AudioPlaybackPort } from 'renderer/facade/domain/AudioPlaybackPort';
import type { TtsFacade } from 'renderer/facade/domain/TtsFacade';
// 合成与播放的共享编排；Provider、凭据和扣费全部留给既有 TtsFacade。
import {
  type AiCapabilityExecutionScope,
  createAiCapabilityExecutionScope,
} from 'shared/ai/aiCapabilityExecutionScope';
import { freezeAiCapabilityRoute } from 'shared/ai/capabilityRoute';
import type { SpeechAudio, TtsCapabilityRoute } from 'shared/tts/types';
import type {
  SpeechPlaybackSnapshot,
  SpeechPlaybackTarget,
} from './speechPlaybackTypes';

type Scope = AiCapabilityExecutionScope<
  { questionKey: string },
  never,
  never,
  SpeechPlaybackSnapshot
>;

/** IO 和请求身份通过组合根注入；缓存只保留当前题的一份有界音频。 */
export interface SpeechPlaybackDependencies {
  tts: TtsFacade;
  player: AudioPlaybackPort;
  createRequestKey?: () => string;
  maxAudioBytes?: number;
}

/** 面试和考试共用的朗读服务；实例由场景拥有，离页必须 dispose。 */
export class SpeechPlaybackService {
  private target: SpeechPlaybackTarget | null = null;
  private targetKey = '';
  private scope: Scope | null = null;
  private pending: { key: string; promise: Promise<void> } | null = null;
  private cache: { key: string; audio: SpeechAudio } | null = null;
  private disposed = false;
  private snapshot: SpeechPlaybackSnapshot = Object.freeze({
    questionKey: null,
    status: 'idle',
  });
  private listeners = new Set<() => void>();

  constructor(private readonly deps: SpeechPlaybackDependencies) {}

  /** 订阅自身状态；观察器失败不能影响合成、计费或播放生命周期。 */
  subscribe = (listener: () => void): (() => void) => {
    if (!this.disposed) this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** 返回稳定快照，便于 useSyncExternalStore 消费。 */
  getSnapshot = (): SpeechPlaybackSnapshot => this.snapshot;

  private emit(snapshot: SpeechPlaybackSnapshot): void {
    this.snapshot = Object.freeze(snapshot);
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        /* 观察器不拥有业务生命周期。 */
      }
    }
  }

  /** 换题或离开有效题干时取消旧作用域并释放旧题缓存。 */
  setTarget(target: SpeechPlaybackTarget | null): void {
    if (this.disposed) return;
    const valid = target?.intent.text.trim() ? target : null;
    const key = valid
      ? JSON.stringify([
          valid.scopeKey,
          valid.questionKey,
          valid.intent.text,
          valid.intent.language ?? 'auto',
        ])
      : '';
    if (key === this.targetKey) return;
    this.stop();
    this.target = valid
      ? Object.freeze({
          ...valid,
          intent: Object.freeze({ ...valid.intent }),
        })
      : null;
    this.targetKey = key;
    this.cache = null;
    this.emit({
      questionKey: this.target?.questionKey ?? null,
      status: 'idle',
    });
  }

  /** 同一在途请求去重；已合成音频重播不再经过 Provider。 */
  play(route: TtsCapabilityRoute): Promise<void> {
    if (this.disposed || !this.target) return Promise.resolve();
    const key = JSON.stringify([this.targetKey, route.selectionKey]);
    if (this.pending?.key === key) return this.pending.promise;
    this.stop();
    const target = this.target;
    const frozenRoute = freezeAiCapabilityRoute(route);
    const requestKey = this.deps.createRequestKey?.() ?? crypto.randomUUID();
    let synthesizing = false;
    const scope = createAiCapabilityExecutionScope<
      { questionKey: string },
      never,
      never,
      SpeechPlaybackSnapshot
    >({
      context: { questionKey: target.questionKey },
      onEvent: snapshot => this.emit(snapshot),
      onCancel: () => {
        if (synthesizing) {
          synthesizing = false;
          this.deps.tts.cancel(requestKey);
        }
      },
    });
    this.scope = scope;
    const run = async () => {
      let phase: 'synthesis' | 'playback' = 'synthesis';
      try {
        let audio = this.cache?.key === key ? this.cache.audio : undefined;
        if (!audio) {
          scope.publish({
            questionKey: target.questionKey,
            status: 'synthesizing',
          });
          audio = await scope.run(async () => {
            synthesizing = true;
            try {
              return await this.deps.tts.synthesize({
                route: frozenRoute,
                intent: target.intent,
                requestKey,
                scopeKey: target.scopeKey,
              });
            } finally {
              synthesizing = false;
            }
          });
          if (!scope.isActive()) return;
          const max = this.deps.maxAudioBytes ?? 10 * 1024 * 1024;
          if (
            audio.mimeType !== 'audio/wav' ||
            audio.bytes.byteLength < 44 ||
            audio.bytes.byteLength > max
          ) {
            throw new Error('tts_audio_size_invalid');
          }
          this.cache = { key, audio };
        }
        if (!scope.isActive()) return;
        phase = 'playback';
        scope.publish({ questionKey: target.questionKey, status: 'playing' });
        await scope.run(() =>
          this.deps.player.play(audio, event => {
            scope.publish({
              questionKey: target.questionKey,
              status: event === 'ended' ? 'idle' : 'error',
              ...(event === 'error' ? { errorPhase: 'playback' as const } : {}),
            });
          })
        );
      } catch (error) {
        scope.publish({
          questionKey: target.questionKey,
          status: 'error',
          errorPhase: phase,
          error,
        });
      } finally {
        if (this.scope === scope) this.pending = null;
      }
    };
    const promise = run();
    this.pending = { key, promise };
    return promise;
  }

  /** 静默停止媒体，只取消尚未完成的合成；保留当前题已完成音频。 */
  stop(): void {
    const scope = this.scope;
    this.scope = null;
    this.pending = null;
    if (scope) void scope.cancel().catch(() => undefined);
    this.deps.player.stop();
    if (!this.disposed)
      this.emit({
        questionKey: this.target?.questionKey ?? null,
        status: 'stopped',
      });
  }

  /** 离页释放作用域、播放器、缓存和订阅，禁止实例再启动。 */
  dispose(): void {
    if (this.disposed) return;
    this.stop();
    this.target = null;
    this.cache = null;
    this.emit({ questionKey: null, status: 'idle' });
    this.listeners.clear();
    this.disposed = true;
  }
}
