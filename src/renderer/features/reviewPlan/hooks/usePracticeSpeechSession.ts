// 复习语音会话协调器：复用 pending transcript 归一化并隔离 partial/final。
import * as React from 'react';
import type {
  PracticeBufferedResult,
  PracticeSpeechService,
} from 'renderer/application/domain/reviewPlan/PracticeSpeechService';
import { reportReviewSpeechIssue } from 'renderer/application/domain/reviewPlan/reviewSpeechNotifications';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { deriveTranscriptState } from 'renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionDraft.state';
import type { PracticeAudioBinding } from 'shared/review-plan/types';
import type { PracticeSpeechDisplayModel } from '../model/reviewPlanDisplayModels';
import { reviewPlanModelText } from '../model/reviewPlanModelText';

const INITIAL_SPEECH: PracticeSpeechDisplayModel = {
  mode: 'buffered_submit',
  availability: 'capability_unavailable',
  captureStatus: 'unavailable',
  recognitionStatus: 'idle',
  devices: [],
  statusMessage: reviewPlanModelText('speech.detecting', '正在检测语音能力…'),
};

/** 复习语音会话 Hook 参数。 */
export interface UsePracticeSpeechSessionInput {
  /** 已按设置页能力组合的复习语音服务。 */
  service: PracticeSpeechService;
  /** 将 final 文字和音频证据写入当前 Attempt。 */
  appendSpeech: (
    text: string,
    bindings: PracticeAudioBinding[]
  ) => Promise<void>;
  /** 只读卡片详情不初始化设备、权限和语音订阅。 */
  enabled?: boolean;
}

/** 复习语音会话 Hook 返回值。 */
export interface UsePracticeSpeechSessionResult {
  /** 当前可直接展示的稳定语音状态。 */
  speech: PracticeSpeechDisplayModel;
  /** 正在等待停止采集和最终结果写入。 */
  isStopping: boolean;
  /** 重新检测设备与能力。 */
  detect: () => Promise<void>;
  /** 切换复习输入设备。 */
  selectDevice: (deviceId: string) => Promise<void>;
  /** 开始或停止当前捕获。 */
  toggleCapture: () => Promise<void>;
  /** 揭晓参考答案前停止捕获并等待音频证据写入。 */
  stopForReveal: () => Promise<void>;
  /** 手动提交已经停止的累积音频。 */
  submitBuffered: () => Promise<void>;
  /** 静音触发后提交并恢复累积捕获。 */
  autoSubmitBuffered: () => Promise<void>;
  /** 清空未提交的累积音频。 */
  clearBuffered: () => Promise<void>;
  /** 播放、暂停或跳转累积音频预览。 */
  previewBuffered: (input: {
    /** 播放或暂停。 */
    mode: 'play' | 'pause';
    /** 可选预览起点。 */
    startSeconds?: number;
  }) => Promise<void>;
}

/** 管理复习独立语音生命周期，partial 永不写入 Attempt。 */
export const usePracticeSpeechSession = (
  input: UsePracticeSpeechSessionInput
): UsePracticeSpeechSessionResult => {
  const [speech, setSpeech] =
    React.useState<PracticeSpeechDisplayModel>(INITIAL_SPEECH);
  const [isStopping, setIsStopping] = React.useState(false);
  const speechRef = React.useRef(speech);
  speechRef.current = speech;
  const detectionActive = React.useRef(false);
  const detectionGeneration = React.useRef(0);
  const lastPartialRef = React.useRef('');
  const lastFinalRef = React.useRef('');
  const pendingAppendRef = React.useRef<Promise<void>>(Promise.resolve());
  const pendingStartRef = React.useRef<Promise<void> | null>(null);
  const pendingStopRef = React.useRef<Promise<void> | null>(null);
  const pendingAutoSubmitRef = React.useRef<Promise<void> | null>(null);
  const captureGenerationRef = React.useRef(0);

  const enqueueAppend = React.useCallback(
    (
      /** 本次追加到回答的文字。 */ text: string,
      /** 本次需要绑定的音频证据。 */ bindings: PracticeAudioBinding[]
    ) => {
      const pending = pendingAppendRef.current.then(() =>
        input.appendSpeech(text, bindings)
      );
      pendingAppendRef.current = pending.catch(() => undefined);
      return pending;
    },
    [input.appendSpeech]
  );

  const detect = React.useCallback(async () => {
    const token = ++detectionGeneration.current;
    try {
      const next = await input.service.detect();
      if (!detectionActive.current || token !== detectionGeneration.current)
        return;
      setSpeech(next);
      if (next.availability !== 'available') {
        reportReviewSpeechIssue(
          getNotificationRuntime().center,
          next.availability
        );
      }
    } catch {
      if (!detectionActive.current || token !== detectionGeneration.current)
        return;
      reportReviewSpeechIssue(
        getNotificationRuntime().center,
        'stt_detect_failed'
      );
      setSpeech(value => ({ ...value, captureStatus: 'unavailable' }));
    }
  }, [input.service]);

  React.useEffect(() => {
    if (input.enabled === false) return undefined;
    let active = true;
    const unsubscribe = input.service.subscribeTranscript(event => {
      if (!active) return;
      const state = deriveTranscriptState({
        nextPartial: event.kind === 'partial' ? event.text : '',
        nextFinal: event.kind === 'final' ? event.text : '',
        lastPartial: lastPartialRef.current,
        lastFinal: lastFinalRef.current,
      });
      lastPartialRef.current = state.lastPartial;
      lastFinalRef.current = state.lastFinal;
      if (state.kind === 'partial') {
        setSpeech(value => ({
          ...value,
          partialTranscript: state.liveTranscript,
        }));
      } else if (state.kind === 'final') {
        setSpeech(value => ({ ...value, partialTranscript: undefined }));
        void enqueueAppend(state.liveTranscript, []);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [enqueueAppend, input.enabled, input.service]);

  React.useEffect(() => {
    if (input.enabled === false) return;
    detectionActive.current = true;
    void detect();
    return () => {
      detectionActive.current = false;
      detectionGeneration.current++;
    };
  }, [detect, input.enabled]);

  const selectDevice = React.useCallback(
    async (deviceId: string) => {
      await input.service.selectDevice(deviceId);
      await detect();
    },
    [detect, input.service]
  );

  const appendResult = React.useCallback(
    async (result: PracticeBufferedResult) => {
      if (result.text.trim() || result.bindings.length > 0) {
        await enqueueAppend(result.text, result.bindings);
      }
    },
    [enqueueAppend]
  );

  const stopCapture = React.useCallback(() => {
    if (pendingStopRef.current) return pendingStopRef.current;
    setIsStopping(true);
    const stop = async () => {
      // 启动失败时也必须走统一停止流程，不能让揭晓和离页被拒绝的 Promise 阻断。
      await pendingStartRef.current?.catch(() => undefined);
      const result = await input.service.stop();
      await appendResult(result);
      await pendingAppendRef.current;
      setSpeech(value => ({
        ...value,
        captureStatus: 'stopped',
        partialTranscript: undefined,
        accumulatedAudio:
          value.mode === 'buffered_submit'
            ? {
                segmentCount:
                  (value.accumulatedAudio?.segmentCount ?? 0) +
                  Math.max(1, result.bindings.length),
                durationLabel: reviewPlanModelText('speech.recorded', '已录制'),
              }
            : value.accumulatedAudio,
      }));
    };
    const pending = stop();
    pendingStopRef.current = pending;
    void pending
      .finally(() => {
        if (pendingStopRef.current === pending) pendingStopRef.current = null;
        setIsStopping(false);
      })
      .catch(() => undefined);
    return pending;
  }, [appendResult, input.service]);

  const startCapture = React.useCallback(async () => {
    if (pendingStartRef.current) return;
    lastPartialRef.current = '';
    lastFinalRef.current = '';
    setSpeech(value => ({ ...value, captureStatus: 'capturing' }));
    const pendingStart = input.service.start();
    pendingStartRef.current = pendingStart;
    try {
      await pendingStart;
    } catch {
      reportReviewSpeechIssue(
        getNotificationRuntime().center,
        'stt_start_failed'
      );
      setSpeech(value => ({
        ...value,
        captureStatus: 'error',
        statusMessage: reviewPlanModelText(
          'speech.startFailed',
          '无法开始语音练习，请检查权限和输入设备。'
        ),
      }));
    } finally {
      if (pendingStartRef.current === pendingStart)
        pendingStartRef.current = null;
    }
  }, [input.service]);

  const toggleCapture = React.useCallback(async () => {
    if (speechRef.current.captureStatus === 'capturing') {
      try {
        await stopCapture();
      } catch {
        reportReviewSpeechIssue(
          getNotificationRuntime().center,
          'stt_stop_failed'
        );
        setSpeech(value => ({
          ...value,
          captureStatus: 'error',
          statusMessage: reviewPlanModelText(
            'speech.stopFailed',
            '停止录音失败，请重试。'
          ),
        }));
      }
      return;
    }
    await startCapture();
  }, [startCapture, stopCapture]);

  const stopForReveal = React.useCallback(async () => {
    captureGenerationRef.current++;
    if (speechRef.current.captureStatus === 'capturing' || pendingStartRef.current) {
      await stopCapture();
    }
    await pendingAutoSubmitRef.current;
    await pendingAppendRef.current;
  }, [stopCapture]);

  const stopOnUnmountRef = React.useRef(stopForReveal);
  stopOnUnmountRef.current = stopForReveal;
  React.useEffect(
    () => () => {
      void stopOnUnmountRef.current().catch(() => undefined);
    },
    [input.service]
  );

  const submitBuffered = React.useCallback(async () => {
    setSpeech(value => ({ ...value, recognitionStatus: 'recognizing' }));
    try {
      const result = await input.service.submitBuffered();
      await appendResult(result);
      setSpeech(value => ({
        ...value,
        recognitionStatus: 'completed',
        accumulatedAudio: undefined,
      }));
    } catch {
      reportReviewSpeechIssue(
        getNotificationRuntime().center,
        'stt_recognition_failed'
      );
      setSpeech(value => ({
        ...value,
        recognitionStatus: 'error',
        statusMessage: reviewPlanModelText(
          'speech.recognitionFailed',
          '语音识别失败，请重试。'
        ),
      }));
    }
  }, [appendResult, input.service]);

  const autoSubmitBuffered = React.useCallback(async () => {
    if (
      speechRef.current.mode !== 'buffered_submit' ||
      speechRef.current.captureStatus !== 'capturing'
    ) {
      return;
    }
    if (pendingAutoSubmitRef.current) return;
    const generation = captureGenerationRef.current;
    const pending = (async () => {
      await stopCapture();
      await submitBuffered();
      if (captureGenerationRef.current === generation) await startCapture();
    })();
    pendingAutoSubmitRef.current = pending;
    try {
      await pending;
    } finally {
      if (pendingAutoSubmitRef.current === pending) pendingAutoSubmitRef.current = null;
    }
  }, [startCapture, stopCapture, submitBuffered]);

  const clearBuffered = React.useCallback(async () => {
    await input.service.clearBuffered();
    setSpeech(value => ({ ...value, accumulatedAudio: undefined }));
  }, [input.service]);

  const previewBuffered = React.useCallback(
    async (previewInput: {
      /** 播放或暂停。 */
      mode: 'play' | 'pause';
      /** 可选预览起点。 */
      startSeconds?: number;
    }) => {
      await input.service.previewBuffered(previewInput);
    },
    [input.service]
  );

  return {
    isStopping,
    speech,
    detect,
    selectDevice,
    toggleCapture,
    stopForReveal,
    submitBuffered,
    autoSubmitBuffered,
    clearBuffered,
    previewBuffered,
  };
};
