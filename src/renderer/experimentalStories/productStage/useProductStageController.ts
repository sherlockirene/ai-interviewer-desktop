// 中文：产品舞台控制器，拥有镜头、消息与可取消介绍的生命周期。
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type StageCamera,
  type StageRect,
  fitStageCamera,
} from './stageCamera';
import { STAGE_HEIGHT, STAGE_WIDTH } from './stageCanvas';
import type {
  StageControllerOptions,
  StageControllerStatus,
} from './stageControllerTypes';
import { type StageMessage, isStageMessage } from './stageProtocol';
import type { StageStep } from './stageTimeline';
import { useStageChapterFlow } from './useStageChapterFlow';
import { useStageGuidePlayback } from './useStageGuidePlayback';
import { useStageIntro } from './useStageIntro';
import { useStageRetry } from './useStageRetry';
const full: StageCamera = { scale: 1, x: 0, y: 0 };
export function useProductStageController({
  autoPlay,
  failure,
  guideOnSmallScreens = false,
}: StageControllerOptions) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const run = useRef<AbortController | null>(null);
  const identity = useRef(0);
  const userIntent = useRef(false);
  const frameReady = useRef(false);
  const launchRequested = useRef(false);
  const [hasExplored, setHasExplored] = useState(false);
  const pending = useRef<((value?: StageMessage) => void) | null>(null);
  const [status, setStatus] = useState<StageControllerStatus>(
    failure ? 'error' : 'loading'
  );
  const [step, setStep] = useState<StageStep>('overview');
  const [guideRect, setGuideRect] = useState<StageRect | null>(null);
  const [camera, setCamera] = useState(full);
  const [width, setWidth] = useState(1120);
  const [generation, setGeneration] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [reduced, setReduced] = useState(false);
  const {
    caption: guideCaption,
    paused: guidePaused,
    cueReady: guideCueReady,
    timingKey: guideTimingKey,
    pausedRef: guidePausedRef,
    togglePause: toggleGuidePause,
    updateCaption: updateGuideCaption,
    begin: beginGuide,
    clear: clearGuide,
    markMoving: markGuideMoving,
    markReady: markGuideReady,
    durationFor: readingDurationFor,
  } = useStageGuidePlayback();
  const statusRef = useRef(status);
  statusRef.current = status;
  const send = useCallback(
    (message: StageMessage) =>
      frame.current?.contentWindow?.postMessage(message, location.origin),
    []
  );
  const clearFocus = useCallback(() => setGuideRect(null), []);
  const returnHome = useCallback(
    (signal: AbortSignal) =>
      new Promise<boolean>(resolve => {
        if (signal.aborted) {
          resolve(false);
          return;
        }
        const finish = (returned: boolean) => {
          clearTimeout(timer);
          signal.removeEventListener('abort', onAbort);
          if (pending.current === acknowledge) pending.current = null;
          resolve(returned);
        };
        const onAbort = () => finish(false);
        const acknowledge = (message?: StageMessage) => {
          if (
            message?.type === 'finished' &&
            message.runId === identity.current
          )
            finish(true);
          else if (message?.type === 'error') {
            setStatus('error');
            finish(false);
          } else if (!message) finish(false);
        };
        const timer = setTimeout(() => {
          setStatus('error');
          finish(false);
        }, 15000);
        pending.current = acknowledge;
        signal.addEventListener('abort', onAbort, { once: true });
        send({ version: 1, type: 'finish', runId: identity.current });
      }),
    [send]
  );
  const stop = useCallback(() => {
    run.current?.abort();
    pending.current?.();
    pending.current = null;
    setGuideRect(null);
    send({ version: 1, type: 'takeover', runId: identity.current });
    setCamera(full);
  }, [send]);
  const takeover = useCallback(() => {
    userIntent.current = true;
    launchRequested.current = false;
    stop();
    setHasExplored(true);
    clearGuide();
    setStatus('exploring');
  }, [clearGuide, stop]);
  const show = useCallback(
    (next: StageStep, signal: AbortSignal): Promise<void> => {
      if (signal.aborted) return Promise.resolve();
      setStep(next);
      setGuideRect(null);
      markGuideMoving(next);
      return new Promise(resolve => {
        const finish = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', finish);
          pending.current = null;
          resolve();
        };
        const timer = setTimeout(() => {
          stop();
          setStatus('error');
          finish();
        }, 15000);
        pending.current = message => {
          if (message?.type === 'target-ready' && !signal.aborted) {
            setCamera(
              fitStageCamera(
                { width: STAGE_WIDTH, height: STAGE_HEIGHT },
                message.rect
              )
            );
            setGuideRect(message.rect);
          }
          finish();
        };
        signal.addEventListener('abort', finish, { once: true });
        send({
          version: 1,
          type: 'navigate',
          runId: identity.current,
          step: next,
        });
      });
    },
    [markGuideMoving, send, stop]
  );
  const intro = useStageIntro({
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
    durationFor: readingDurationFor,
    pausedRef: guidePausedRef,
  });
  const explore = useCallback(() => {
    userIntent.current = true;
    if (!frameReady.current) {
      launchRequested.current = true;
      return;
    }
    if (
      autoPlay &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      (guideOnSmallScreens || window.innerWidth >= 768)
    )
      intro();
    else takeover();
  }, [autoPlay, guideOnSmallScreens, intro, takeover]);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => {
      setReduced(media.matches);
      if (media.matches && statusRef.current === 'intro') takeover();
    };
    change();
    media.addEventListener('change', change);
    const observer = new ResizeObserver(entries =>
      setWidth(entries[0].contentRect.width)
    );
    if (box.current) observer.observe(box.current);
    return () => {
      media.removeEventListener('change', change);
      observer.disconnect();
    };
  }, [takeover]);
  useEffect(() => {
    if (failure && generation === 0) return;
    let initialized = false;
    const timeout = setTimeout(() => {
      if (!initialized) setStatus('error');
    }, 15000);
    const onMessage = (event: MessageEvent) => {
      if (
        !isStageMessage(
          event,
          location.origin,
          frame.current?.contentWindow ?? null
        )
      )
        return;
      const message = event.data as StageMessage;
      if (
        (message.type === 'takeover' || message.type === 'exit') &&
        message.runId === identity.current
      ) {
        if (message.type === 'exit') setExpanded(false);
        takeover();
        return;
      }
      if (message.type === 'ready' && !initialized) {
        initialized = true;
        clearTimeout(timeout);
        frameReady.current = true;
        if (launchRequested.current) {
          launchRequested.current = false;
          explore();
        } else
          setStatus(current =>
            current === 'loading' || current === 'error' ? 'ready' : current
          );
      } else if (
        message.runId === identity.current &&
        message.type === 'guide-progress'
      ) {
        updateGuideCaption(message.caption);
      } else if (
        message.runId === identity.current &&
        message.type === 'target-ready'
      ) {
        updateGuideCaption('');
        markGuideReady();
        pending.current?.(message);
      } else if (
        message.runId === identity.current &&
        message.type === 'finished'
      ) {
        pending.current?.(message);
      } else if (
        message.type === 'error' &&
        (message.runId === identity.current || !initialized)
      ) {
        stop();
        setStatus('error');
      }
    };
    const interrupt = (event?: Event) => {
      if (
        event?.type === 'pointerdown' &&
        event.target instanceof Element &&
        event.target.closest('[data-stage-guide-card]')
      )
        return;
      if (
        statusRef.current === 'intro' ||
        statusRef.current === 'complete' ||
        launchRequested.current
      )
        takeover();
    };
    const hidden = () => {
      if (document.hidden) interrupt();
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('pointerdown', interrupt, { passive: true });
    window.addEventListener('wheel', interrupt, { passive: true });
    window.addEventListener('touchstart', interrupt, { passive: true });
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clearTimeout(timeout);
      stop();
      window.removeEventListener('message', onMessage);
      window.removeEventListener('pointerdown', interrupt);
      window.removeEventListener('wheel', interrupt);
      window.removeEventListener('touchstart', interrupt);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [
    explore,
    failure,
    generation,
    markGuideReady,
    stop,
    takeover,
    updateGuideCaption,
  ]);
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(false);
        takeover();
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [takeover]);
  const choose = useStageChapterFlow({
    identity,
    run,
    stop,
    setHasExplored,
    beginGuide,
    setStatus,
    show,
    statusRef,
    durationFor: readingDurationFor,
    pausedRef: guidePausedRef,
  });
  const retry = useStageRetry({
    stop,
    setStatus,
    userIntent,
    frameReady,
    launchRequested,
    setHasExplored,
    clearGuide,
    setGeneration,
  });
  return {
    frame,
    box,
    status,
    step,
    guideRect,
    camera,
    width,
    generation,
    expanded,
    reduced,
    takeover,
    explore,
    hasExplored,
    focused:
      camera.scale > 1.01 || Math.abs(camera.x) > 2 || Math.abs(camera.y) > 2,
    intro,
    choose,
    retry,
    setExpanded,
    guideCaption,
    guidePaused,
    guideCueReady,
    guideTimingKey,
    guideDurationMs: readingDurationFor(step),
    toggleGuidePause,
  };
}
