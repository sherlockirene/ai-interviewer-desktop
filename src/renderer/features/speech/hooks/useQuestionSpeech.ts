// 场景共用朗读 Hook；只管理显示与资源探测，合成/缓存/取消归共享服务。
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  registerQuestionSpeechStop,
  stopQuestionSpeech,
} from 'renderer/application/domain/speech/speechAudioFocus';
import type {
  SpeechPlaybackSnapshot,
  SpeechPlaybackTarget,
} from 'renderer/application/domain/speech/speechPlaybackTypes';
import {
  type QuestionSpeechRuntime,
  createQuestionSpeechRuntime,
} from 'renderer/application/runtime/factories/createQuestionSpeechRuntime';

/** 纯展示状态和动作，可由面试、考试组件直接消费。 */
export interface QuestionSpeechViewState {
  status: SpeechPlaybackSnapshot['status'];
  errorPhase?: SpeechPlaybackSnapshot['errorPhase'];
  canPlay: boolean;
  blocked: boolean;
  onPlay: () => Promise<void>;
  onStop: () => void;
}
interface UseQuestionSpeechInput {
  target: SpeechPlaybackTarget | null;
  blocked: boolean;
  createRuntime?: () => QuestionSpeechRuntime;
}

/** 不自动朗读；每次手动开始冻结路由，换题/停止使迟到探测失效。 */
export const useQuestionSpeech = ({
  target,
  blocked,
  createRuntime = createQuestionSpeechRuntime,
}: UseQuestionSpeechInput): QuestionSpeechViewState => {
  const runtime = useRef<QuestionSpeechRuntime | null>(null);
  const generation = useRef(0);
  const probing = useRef(false);
  const current = useRef({ target, blocked });
  current.current = { target, blocked };
  const [status, setStatus] =
    useState<SpeechPlaybackSnapshot['status']>('idle');
  const [errorPhase, setErrorPhase] =
    useState<SpeechPlaybackSnapshot['errorPhase']>();
  const stop = useCallback(() => {
    generation.current += 1;
    probing.current = false;
    runtime.current?.service.stop();
  }, []);

  // 在 effect 中创建所有者，StrictMode 重挂载不会复用已 dispose 的实例。
  useLayoutEffect(() => {
    const instance = createRuntime();
    runtime.current = instance;
    const unsubscribe = instance.service.subscribe(() => {
      const snapshot = instance.service.getSnapshot();
      setStatus(snapshot.status);
      setErrorPhase(snapshot.errorPhase);
    });
    instance.service.setTarget(current.current.target);
    const unregister = registerQuestionSpeechStop(stop);
    return () => {
      generation.current += 1;
      probing.current = false;
      unregister();
      unsubscribe();
      instance.service.dispose();
      runtime.current = null;
    };
  }, [createRuntime, stop]);

  useLayoutEffect(() => {
    generation.current += 1;
    probing.current = false;
    runtime.current?.service.setTarget(target);
    if (blocked) stop();
  }, [
    target?.scopeKey,
    target?.questionKey,
    target?.intent.text,
    target?.intent.language,
    blocked,
    stop,
  ]);

  const onPlay = useCallback(async () => {
    const instance = runtime.current;
    const input = current.current;
    if (
      !instance ||
      !input.target?.intent.text.trim() ||
      input.blocked ||
      probing.current
    )
      return;
    stopQuestionSpeech();
    const token = generation.current;
    probing.current = true;
    setStatus('synthesizing');
    setErrorPhase(undefined);
    try {
      const resolution = await instance.resolveRoute();
      if (token !== generation.current || current.current.blocked) return;
      if (resolution.status === 'unavailable') {
        setStatus('error');
        setErrorPhase('synthesis');
        return;
      }
      await instance.service.play(resolution.route);
    } catch {
      if (token === generation.current) {
        setStatus('error');
        setErrorPhase('synthesis');
      }
    } finally {
      if (token === generation.current) probing.current = false;
    }
  }, []);
  return {
    status,
    errorPhase,
    canPlay: Boolean(target?.intent.text.trim()) && !blocked,
    blocked,
    onPlay,
    onStop: stop,
  };
};
