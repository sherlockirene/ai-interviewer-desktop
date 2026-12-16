// 中文：宣传画布只渲染正式应用，使用隔离内存桥；镜头不进入产品布局。
import { useEffect, useMemo, useState } from 'react';
import {
  RouterProvider,
  createMemoryRouter,
  createRoutesFromElements,
} from 'react-router-dom';
import { EULA_VERSION } from 'renderer/features/legal/eula/eulaAcceptance';
import { installFullApplicationAcceptanceRuntime } from 'renderer/dev/storybook/fullApplicationAcceptanceRuntime';
import { ProductStageCursor } from './ProductStageCursor';
import { ProductStageAppRoot } from './ProductStageAppRoot';
import { ProductStageRouteTree } from './ProductStageRoutes';
import { ProductStageSpotlight } from './ProductStageSpotlight';
import { PRODUCT_TOUR_TARGETS } from './productTourTargets';
import {
  findStageTarget,
  finishProductStageGuide,
  runProductStageGuide,
} from './runProductStageGuide';
import { installMarketingSimulation } from './simulation/installMarketingSimulation';
import type { StageRect } from './stageCamera';
import { STAGE_HEIGHT, STAGE_WIDTH } from './stageCanvas';
import type { StageGuideCursorState } from './stageInteraction';
import { type StageMessage, isStageMessage } from './stageProtocol';
import type { StageStep } from './stageTimeline';
import './productStageGuide.css';

export function ProductStageApplication({
  themeMode = 'dark',
}: { /** 中文：完整页面的演示主题。 */ themeMode?: 'dark' | 'light' } = {}) {
  const [ready, setReady] = useState(false);
  const [guideCursor, setGuideCursor] = useState<StageGuideCursorState>({
    x: 0,
    y: 0,
    visible: false,
    pressing: false,
  });
  const [spotlightRect, setSpotlightRect] = useState<StageRect | null>(null);
  const router = useMemo(
    () =>
      createMemoryRouter(createRoutesFromElements(ProductStageRouteTree), {
        initialEntries: ['/'],
      }),
    []
  );
  useEffect(() => {
    const lifetime = new AbortController();
    let scene: AbortController | undefined;
    let cleanup: (() => void) | undefined;
    let stopped = false;
    let lastRunId = 0;
    let guidedTarget: HTMLElement | null = null;
    const sampleSessionSelected = { current: false };
    const post = (message: StageMessage) =>
      window.parent.postMessage(message, window.location.origin);
    const progress = (runId: number, step: StageStep, caption: string) =>
      post({ version: 1, type: 'guide-progress', runId, step, caption });
    const clearGuidedTarget = (clearSpotlight = true) => {
      guidedTarget?.removeAttribute('data-marketing-guide-target');
      guidedTarget = null;
      if (clearSpotlight) setSpotlightRect(null);
    };
    const navigate = async (
      message: Extract<StageMessage, { type: 'navigate' }>
    ) => {
      lastRunId = message.runId;
      scene?.abort();
      clearGuidedTarget();
      scene = new AbortController();
      const signal = scene.signal;
      try {
        const element = await runProductStageGuide({
          signal,
          runId: message.runId,
          step: message.step,
          setGuideCursor,
          sampleSessionSelected,
          progress,
        });
        if (!element || signal.aborted) return;
        element.setAttribute('data-marketing-guide-target', 'true');
        guidedTarget = element;
        const rect = element.getBoundingClientRect();
        const x = Math.min(STAGE_WIDTH - 1, Math.max(0, rect.x));
        const y = Math.min(STAGE_HEIGHT - 1, Math.max(0, rect.y));
        const targetRect = {
          x,
          y,
          width: Math.min(rect.width, STAGE_WIDTH - x),
          height: Math.min(rect.height, STAGE_HEIGHT - y),
        };
        setSpotlightRect(targetRect);
        post({
          version: 1,
          type: 'target-ready',
          runId: message.runId,
          step: message.step,
          rect: targetRect,
        });
        setGuideCursor(cursor => ({
          ...cursor,
          visible: false,
          pressing: false,
        }));
      } catch {
        setGuideCursor(cursor => ({
          ...cursor,
          visible: false,
          pressing: false,
        }));
        if (!signal.aborted)
          post({ version: 1, type: 'error', runId: message.runId });
      }
    };
    const finishGuide = async (
      message: Extract<StageMessage, { type: 'finish' }>
    ) => {
      lastRunId = message.runId;
      scene?.abort();
      scene = new AbortController();
      const signal = scene.signal;
      try {
        const finished = await finishProductStageGuide({
          signal,
          runId: message.runId,
          step: 'practice',
          setGuideCursor,
          sampleSessionSelected,
          progress,
        });
        if (!finished || signal.aborted) return;
        clearGuidedTarget();
        setGuideCursor(cursor => ({
          ...cursor,
          visible: false,
          pressing: false,
        }));
        post({ version: 1, type: 'finished', runId: message.runId });
      } catch {
        if (!signal.aborted)
          post({ version: 1, type: 'error', runId: message.runId });
      }
    };
    const onMessage = (event: MessageEvent) => {
      if (!isStageMessage(event, location.origin, window.parent)) return;
      const message = event.data as StageMessage;
      if (message.type === 'navigate') void navigate(message);
      if (message.type === 'finish') void finishGuide(message);
      if (message.type === 'takeover') {
        scene?.abort();
        clearGuidedTarget();
        setGuideCursor(cursor => ({
          ...cursor,
          visible: false,
          pressing: false,
        }));
      }
    };
    window.addEventListener('message', onMessage);
    const interruptGuide = () => {
      if (scene && !scene.signal.aborted) {
        sampleSessionSelected.current = false;
        post({ version: 1, type: 'takeover', runId: lastRunId });
      }
    };
    window.addEventListener('pointerdown', interruptGuide, true);
    window.addEventListener('wheel', interruptGuide, { passive: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape')
        post({ version: 1, type: 'exit', runId: lastRunId });
    };
    window.addEventListener('keydown', onKeyDown, true);
    void installFullApplicationAcceptanceRuntime(window, {
      signal: lifetime.signal,
      initialSettings: {
        themePreferences: { mode: themeMode, accent: 'mint' },
        uiFontScale: 100,
        acceptedEulaVersion: EULA_VERSION,
      },
    })
      .then(async restore => {
        if (stopped) {
          restore();
          return;
        }
        const restoreSimulation = await installMarketingSimulation(
          window
        ).catch(error => {
          restore();
          throw error;
        });
        if (stopped) {
          restoreSimulation();
          restore();
          return;
        }
        cleanup = () => {
          restoreSimulation();
          restore();
        };
        setReady(true);
        try {
          await findStageTarget(
            PRODUCT_TOUR_TARGETS.emptyInterview,
            lifetime.signal
          );
          if (!stopped) post({ version: 1, type: 'ready', runId: 0 });
        } catch {
          if (!stopped) post({ version: 1, type: 'error', runId: 0 });
        }
      })
      .catch(() => {
        if (!stopped) post({ version: 1, type: 'error', runId: 0 });
      });
    return () => {
      stopped = true;
      scene?.abort();
      clearGuidedTarget(false);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('pointerdown', interruptGuide, true);
      window.removeEventListener('wheel', interruptGuide);
      window.removeEventListener('keydown', onKeyDown, true);
      queueMicrotask(() => {
        lifetime.abort();
        cleanup?.();
        router.dispose();
      });
    };
  }, [router, themeMode]);
  return ready ? (
    <>
      <ProductStageAppRoot>
        <RouterProvider router={router} />
      </ProductStageAppRoot>
      <ProductStageSpotlight rect={spotlightRect} />
      <ProductStageCursor {...guideCursor} />
    </>
  ) : null;
}
