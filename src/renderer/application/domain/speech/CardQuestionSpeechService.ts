// 卡片题目语音的持久资产业务边界；合成只走现有 TtsFacade。
import type { TtsFacade } from 'renderer/facade/domain/TtsFacade';
import type { AiCapabilityRouteResolution } from 'shared/ai/capabilityRoute';
import type { AppError } from 'shared/appError';
import type {
  CardQuestionSpeechAsset,
  CardQuestionSpeechStorage,
} from 'shared/tts/cardQuestionSpeech';
import type { TtsCapabilityRoute, TtsRequestPriority } from 'shared/tts/types';

/** 卡片内容和资产 IO 分离，读取旧资产不依赖当前 Provider 是否可用。 */
export interface CardQuestionSpeechDependencies {
  storage: CardQuestionSpeechStorage;
  getCard: (
    id: string
  ) => Promise<{ cardId: string; questionText: string } | null>;
  tts: TtsFacade;
  resolveRoute: () => Promise<
    AiCapabilityRouteResolution<TtsCapabilityRoute, AppError>
  >;
  now: () => number;
  createId: () => string;
}
interface PendingAsset {
  promise: Promise<CardQuestionSpeechAsset>;
  regenerate: boolean;
  promote: () => void;
  retainWindow: (window: number) => void;
  cancelPrefetch: () => void;
  cancel: () => void;
}
/** 比较无需保存凭据的语音来源。 */
const sameVoice = (
  voice: CardQuestionSpeechAsset['voice'],
  route: TtsCapabilityRoute
) =>
  voice.providerId === route.providerId &&
  voice.serviceId === route.serviceId &&
  voice.model === route.model &&
  voice.voiceId === route.voiceId &&
  (voice.source ?? 'local') === route.source;
/** 持久资产读取不排队；同卡生成去重，Local 资源由执行边界统一调度。 */
export class CardQuestionSpeechService {
  private pending = new Map<string, PendingAsset>();
  private window = 0;
  constructor(private readonly deps: CardQuestionSpeechDependencies) {}

  /** 正常读取永远优先复用已有资产，即使当前正在显式重建。 */
  ensure(cardId: string, regenerate = false): Promise<CardQuestionSpeechAsset> {
    return this.ensureAsset(cardId, regenerate, 'interactive');
  }

  /** 模拟面试按当前模型和音色复用资产，复习页原有固定资产规则不变。 */
  async ensureCurrentVoice(
    /** 已持久化的面试题卡标识。 */ cardId: string
  ): Promise<CardQuestionSpeechAsset> {
    const resolution = await this.deps.resolveRoute();
    if (resolution.status !== 'available')
      throw new Error('card_speech_route_unavailable');
    const existing = await this.deps.storage.getCardQuestionSpeech(cardId);
    const route = resolution.route;
    const changed = existing && !sameVoice(existing.voice, route);
    return this.ensureAsset(
      cardId,
      Boolean(changed),
      'interactive',
      undefined,
      route
    );
  }

  private async ensureAsset(
    cardId: string,
    regenerate: boolean,
    priority: TtsRequestPriority,
    window?: number,
    selectedRoute?: TtsCapabilityRoute
  ): Promise<CardQuestionSpeechAsset> {
    const card = await this.deps.getCard(cardId);
    if (!card?.questionText.trim())
      throw new Error('card_speech_card_unavailable');
    const existing = await this.deps.storage.getCardQuestionSpeech(cardId);
    if (
      existing &&
      !regenerate &&
      (!selectedRoute ||
        (sameVoice(existing.voice, selectedRoute) &&
          existing.questionText === card.questionText))
    ) {
      if (existing.questionText !== card.questionText)
        throw new Error('card_speech_question_changed');
      return existing;
    }
    const shouldRegenerate =
      regenerate ||
      Boolean(
        existing &&
          selectedRoute &&
          (!sameVoice(existing.voice, selectedRoute) ||
            existing.questionText !== card.questionText)
      );
    const current = this.pending.get(cardId);
    if (current) {
      if (priority === 'interactive') current.promote();
      else if (window !== undefined) current.retainWindow(window);
      if (shouldRegenerate && !current.regenerate) {
        await current.promise;
        return this.ensureAsset(cardId, true, priority, window, selectedRoute);
      }
      const asset = await current.promise;
      if (selectedRoute && !sameVoice(asset.voice, selectedRoute))
        return this.ensureAsset(cardId, true, priority, window, selectedRoute);
      return asset;
    }
    let interactive = priority === 'interactive';
    let cancelled = false;
    let retainedWindow = window;
    let cancelQueued = () => {};
    let cancelRequest = () => {};
    const captureRequest = (id: string) => {
      cancelQueued = () => this.deps.tts.cancel(id, { queuedOnly: true });
      cancelRequest = () => this.deps.tts.cancel(id);
    };
    const assertCurrent = () => {
      if (cancelled) throw new Error('card_speech_cancelled');
      if (!interactive && retainedWindow !== this.window)
        throw new Error('card_speech_prefetch_stopped');
    };
    const task = Promise.resolve().then(() =>
      this.prepare(
        card,
        existing,
        shouldRegenerate,
        () => (interactive ? 'interactive' : 'background'),
        assertCurrent,
        captureRequest,
        selectedRoute
      )
    );
    const pending = {
      promise: task,
      regenerate: shouldRegenerate,
      promote: () => {
        interactive = true;
      },
      retainWindow: (value: number) => {
        retainedWindow = value;
      },
      cancelPrefetch: () => {
        if (!interactive) cancelQueued();
      },
      cancel: () => {
        cancelled = true;
        cancelRequest();
      },
    };
    this.pending.set(cardId, pending);
    void task
      .finally(() => {
        if (this.pending.get(cardId) === pending) this.pending.delete(cardId);
      })
      .catch(() => undefined);
    return task;
  }

  private async prepare(
    card: { cardId: string; questionText: string },
    existing: CardQuestionSpeechAsset | null,
    regenerate: boolean,
    priority: () => TtsRequestPriority,
    assertCurrent: () => void,
    captureRequest: (id: string) => void,
    selectedRoute?: TtsCapabilityRoute
  ): Promise<CardQuestionSpeechAsset> {
    assertCurrent();
    const resolution = selectedRoute
      ? { status: 'available' as const, route: selectedRoute }
      : await this.deps.resolveRoute();
    if (resolution.status !== 'available')
      throw new Error('card_speech_route_unavailable');
    assertCurrent();
    const route = resolution.route;
    const id = this.deps.createId();
    captureRequest(id);
    const audio = await this.deps.tts.synthesize({
      route,
      intent: { text: card.questionText },
      requestKey: id,
      scopeKey: `card-speech:${card.cardId}`,
      priority: priority(),
    });
    assertCurrent();
    const { providerId, serviceId, model, voiceId, source } = route;
    return this.deps.storage.saveCardQuestionSpeech({
      asset: {
        id,
        cardId: card.cardId,
        questionText: card.questionText,
        createdAt: this.deps.now(),
        voice: { providerId, serviceId, model, voiceId, source },
        audio,
      },
      ...(existing && regenerate ? { replaceAssetId: existing.id } : {}),
    });
  }
  /** 关闭自动朗读或离页后停止排入后续预取，已完成资产保留。 */
  stopPrefetch(): void {
    this.window++;
    for (const pending of this.pending.values()) pending.cancelPrefetch();
  }

  /** 主动停止单卡合成，迟到的结果不得替换已有资产。 */
  cancel(cardId: string): void {
    this.pending.get(cardId)?.cancel();
  }

  /** 新窗口替换旧预取游标；不无界排队，每次只预取当前及后续两张。 */
  async prefetch(cardIds: readonly string[]): Promise<void> {
    const token = ++this.window;
    const ids = [...new Set(cardIds)].slice(0, 3);
    for (const [id, pending] of this.pending) {
      if (ids.includes(id)) pending.retainWindow(token);
      else pending.cancelPrefetch();
    }
    for (const cardId of ids) {
      if (token !== this.window) break;
      try {
        await this.ensureAsset(cardId, false, 'background', token);
      } catch {
        /* 语音失败不阻断计划或作答。 */
      }
    }
  }
}
