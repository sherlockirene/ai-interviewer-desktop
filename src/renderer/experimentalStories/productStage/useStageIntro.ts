// 中文：协调完整三幕自动导览的开始、逐幕停留与结束清理。
import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
} from 'react';
import type { StageCamera } from './stageCamera';
import type { StageControllerStatus } from './stageControllerTypes';
import { type StageStep, runStageIntro } from './stageTimeline';

interface StageIntroOptions {
  identity: MutableRefObject<number>;
  run: MutableRefObject<AbortController | null>;
  stop: () => void;
  beginGuide: () => void;
  clearGuide: () => void;
  clearFocus: () => void;
  setHasExplored: Dispatch<SetStateAction<boolean>>;
  setStatus: Dispatch<SetStateAction<StageControllerStatus>>;
  setCamera: Dispatch<SetStateAction<StageCamera>>;
  show: (step: StageStep, signal: AbortSignal) => Promise<void>;
  returnHome: (signal: AbortSignal) => Promise<boolean>;
  durationFor: (step: StageStep) => number;
  pausedRef: MutableRefObject<boolean>;
}

const full: StageCamera = { scale: 1, x: 0, y: 0 };

export function useStageIntro({
  identity,
  run,
  stop,
  beginGuide,
  clearGuide,
  clearFocus,
  setHasExplored,
  setStatus,
  setCamera,
  show,
  returnHome,
  durationFor,
  pausedRef,
}: StageIntroOptions) {
  return useCallback(() => {
    stop();
    identity.current += 1;
    beginGuide();
    const controller = new AbortController();
    run.current = controller;
    setHasExplored(true);
    setStatus('intro');
    void (async () => {
      try {
        await runStageIntro(
          controller.signal,
          step => show(step, controller.signal),
          durationFor,
          () => pausedRef.current
        );
        if (controller.signal.aborted) return;
        const returned = await returnHome(controller.signal);
        if (controller.signal.aborted) return;
        if (!returned) {
          setStatus('error');
          return;
        }
        clearFocus();
        setCamera(full);
        clearGuide();
        setStatus('complete');
      } catch {
        if (!controller.signal.aborted) setStatus('error');
      }
    })();
  }, [
    beginGuide,
    clearGuide,
    clearFocus,
    durationFor,
    identity,
    pausedRef,
    run,
    returnHome,
    setCamera,
    setHasExplored,
    setStatus,
    show,
    stop,
  ]);
}
