// 中文：管理用户直达单个章节后的真实界面定位与讲解停留。
import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
} from 'react';
import type { StageControllerStatus } from './stageControllerTypes';
import { type StageStep, holdStageNarration } from './stageTimeline';

interface StageChapterFlowOptions {
  identity: MutableRefObject<number>;
  run: MutableRefObject<AbortController | null>;
  stop: () => void;
  setHasExplored: Dispatch<SetStateAction<boolean>>;
  beginGuide: () => void;
  setStatus: Dispatch<SetStateAction<StageControllerStatus>>;
  show: (step: StageStep, signal: AbortSignal) => Promise<void>;
  statusRef: MutableRefObject<StageControllerStatus>;
  durationFor: (step: StageStep) => number;
  pausedRef: MutableRefObject<boolean>;
}

export function useStageChapterFlow({
  identity,
  run,
  stop,
  setHasExplored,
  beginGuide,
  setStatus,
  show,
  statusRef,
  durationFor,
  pausedRef,
}: StageChapterFlowOptions) {
  return useCallback(
    (step: StageStep) => {
      stop();
      identity.current += 1;
      setHasExplored(true);
      beginGuide();
      setStatus('intro');
      const controller = new AbortController();
      run.current = controller;
      void show(step, controller.signal).then(async () => {
        if (controller.signal.aborted || statusRef.current !== 'intro') return;
        await holdStageNarration(
          controller.signal,
          durationFor(step),
          () => pausedRef.current
        );
        if (!controller.signal.aborted && statusRef.current === 'intro')
          setStatus('exploring');
      });
    },
    [
      beginGuide,
      durationFor,
      identity,
      pausedRef,
      run,
      setHasExplored,
      setStatus,
      show,
      statusRef,
      stop,
    ]
  );
}
