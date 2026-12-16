// 中文：集中重置演示 iframe 的失败状态与重新加载身份。
import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
} from 'react';
import type { StageControllerStatus } from './stageControllerTypes';

interface StageRetryOptions {
  stop: () => void;
  setStatus: Dispatch<SetStateAction<StageControllerStatus>>;
  userIntent: MutableRefObject<boolean>;
  frameReady: MutableRefObject<boolean>;
  launchRequested: MutableRefObject<boolean>;
  setHasExplored: Dispatch<SetStateAction<boolean>>;
  clearGuide: () => void;
  setGeneration: Dispatch<SetStateAction<number>>;
}

export function useStageRetry({
  stop,
  setStatus,
  userIntent,
  frameReady,
  launchRequested,
  setHasExplored,
  clearGuide,
  setGeneration,
}: StageRetryOptions) {
  return useCallback(() => {
    stop();
    setStatus('loading');
    userIntent.current = false;
    frameReady.current = false;
    launchRequested.current = false;
    setHasExplored(false);
    clearGuide();
    setGeneration(value => value + 1);
  }, [
    clearGuide,
    frameReady,
    launchRequested,
    setGeneration,
    setHasExplored,
    setStatus,
    stop,
    userIntent,
  ]);
}
