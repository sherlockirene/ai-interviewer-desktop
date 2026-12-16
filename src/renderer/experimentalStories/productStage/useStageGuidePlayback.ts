// 中文：隔离自动讲解的暂停状态、字幕与逐幕阅读时长。
import { useCallback, useRef, useState } from 'react';
import { estimateGuideReadingMs, stageNarration } from './guideNarration';
import type { StageStep } from './stageTimeline';

const openingCaption = '正在打开示例面试…';

export function useStageGuidePlayback() {
  const [caption, setCaption] = useState('');
  const [paused, setPaused] = useState(false);
  const [cue, setCue] = useState({ ready: false, key: 0 });
  const pausedRef = useRef(false);
  const captionRef = useRef('');

  const updatePaused = useCallback((next: boolean) => {
    pausedRef.current = next;
    setPaused(next);
  }, []);
  const togglePause = useCallback(() => {
    updatePaused(!pausedRef.current);
  }, [updatePaused]);
  const updateCaption = useCallback((next: string) => {
    captionRef.current = next;
    setCaption(next);
  }, []);
  const begin = useCallback(() => {
    updatePaused(false);
    updateCaption(openingCaption);
    setCue(current => ({ ...current, ready: false }));
  }, [updateCaption, updatePaused]);
  const clear = useCallback(() => {
    updatePaused(false);
    updateCaption('');
    setCue(current => ({ ...current, ready: false }));
  }, [updateCaption, updatePaused]);
  const markMoving = useCallback(
    (step: StageStep) => {
      updateCaption(`正在前往${stageNarration[step].label}…`);
      setCue(current => ({ ...current, ready: false }));
    },
    [updateCaption]
  );
  const markReady = useCallback(() => {
    setCue(current => ({ ready: true, key: current.key + 1 }));
  }, []);
  const durationFor = useCallback((step: StageStep) => {
    const narration = stageNarration[step];
    return estimateGuideReadingMs(
      narration.title,
      narration.body,
      captionRef.current
    );
  }, []);

  return {
    caption,
    paused,
    cueReady: cue.ready,
    timingKey: cue.key,
    pausedRef,
    updatePaused,
    togglePause,
    updateCaption,
    begin,
    clear,
    markMoving,
    markReady,
    durationFor,
  };
}
