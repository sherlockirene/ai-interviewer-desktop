import type { DocumentParserSession } from 'renderer/infrastructure/documents/documentParserClient';
// 中文：共享文档导入编排；业务只在可提交时消费正文，来源差异由原 OCR 框架处理。
import { freezeAiCapabilityRoute } from 'shared/ai/capabilityRoute';
import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
import type { DocumentExtraction, DocumentInput } from 'shared/documents/types';
import type { OcrCapabilityRoute } from 'shared/ocr/capabilityRoute';
import { createDocumentImportTimeout } from './DocumentImportTimeout';
import { recognizeDocumentPages } from './DocumentOcrRecognition';
import {
  getDocumentImportFailureReason,
  reportDocumentImportFailure,
} from './documentImportFailure';
import type {
  DocumentImportDependencies,
  DocumentImportState,
  DocumentImportTask,
} from './documentImportTypes';
import {
  canReRecognizePdfPages,
  markDocumentPagesForOcr,
  resolveDocumentPageOcrRequest,
} from './documentPageRange';

/** 中文：创建独立目标的导入任务，调用方在目标变化时 invalidate。 */
export const createDocumentImportTask = (
  /** 中文：共享解析、OCR、通知与业务提交边界。 */ deps: DocumentImportDependencies
): DocumentImportTask => {
  const now = deps.now ?? (() => performance.now());
  let state: DocumentImportState = { phase: 'idle' };
  let parseDurationMs = 0;
  let ocrDurationMs = 0;
  let generation = 0;
  let parser: DocumentParserSession | undefined;
  let input: DocumentInput | undefined;
  let controller = new AbortController();
  let offeredRoute: OcrCapabilityRoute | null = null;
  let frozenRoute: OcrCapabilityRoute | undefined;
  let pauseRequested = false;
  const listeners = new Set<() => void>();
  const update = (patch: Partial<DocumentImportState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };
  const release = () => {
    parser?.dispose();
    parser = undefined;
  };
  const cancel = () => {
    generation += 1;
    controller.abort();
    release();
    pauseRequested = false;
    update({ phase: 'cancelled', pauseRequested: false });
  };
  const pause = () => {
    if (state.phase === 'parsing' && input) {
      generation += 1;
      controller.abort();
      release();
      pauseRequested = false;
      update({
        phase: 'paused',
        pausedStage: 'parsing',
        pauseRequested: false,
      });
      return;
    }
    if (state.phase === 'ocr' && !pauseRequested) {
      pauseRequested = true;
      update({ pauseRequested: true });
    }
  };
  const budget = createDocumentImportTimeout(
    DOCUMENT_IMPORT_POLICY.taskTimeoutMs,
    () => {
      generation += 1;
      controller.abort();
      release();
      fail('document_timeout');
    }
  );
  const current = (id: number) =>
    id === generation && !controller.signal.aborted;
  const fail = (reason: string) =>
    reportDocumentImportFailure(reason, update, deps.notify);
  const commit = async (id: number, result: DocumentExtraction) => {
    if (!current(id)) return;
    if (!result.text.trim()) {
      fail('document_empty');
      release();
      return;
    }
    update({
      phase: 'preview',
      document: result,
      errorReason: undefined,
      canReRecognizePages: false,
    });
    await deps.onReady(result, () => current(id));
    if (current(id)) {
      release();
      update({
        canReRecognizePages: canReRecognizePdfPages(result, Boolean(input)),
      });
    }
  };
  const waitForOcr = (
    /** 中文：当前设置中的路由快照；无路由时保留任务并提示用户配置。 */
    route = deps.getOcrRoute()
  ) => {
    offeredRoute = route ? freezeAiCapabilityRoute(route) : null;
    update({
      phase: 'waiting_ocr',
      ocrSource: route?.source,
      ocrProviderName: route?.providerId,
      ocrModelName: route?.model ?? undefined,
    });
    if (!route) deps.notify('document_ocr_not_configured');
  };
  /** 中文：统一执行已确认或零费用本地路由的扫描页识别。 */
  const runOcr = async (
    /** 中文：本轮冻结路由；收费来源仍须匹配已展示给用户的确认路由。 */
    route = frozenRoute ?? deps.getOcrRoute()
  ) => {
    const original = state.document;
    if (!original || !parser) return;
    if (!route) {
      waitForOcr(route);
      return;
    }
    // 中文：确认期间若换成另一收费路由，先刷新来源提示，等待再次明确确认。
    if (
      !frozenRoute &&
      route.source !== 'local' &&
      JSON.stringify(route) !== JSON.stringify(offeredRoute)
    ) {
      waitForOcr(route);
      return;
    }
    frozenRoute = freezeAiCapabilityRoute(route);
    const id = generation;
    pauseRequested = false;
    update({
      phase: 'ocr',
      pausedStage: undefined,
      pauseRequested: false,
      errorReason: undefined,
      failedPages: [],
      ...(state.phase === 'partial'
        ? {
            ocrTargetPages: original.pages
              .filter(page => page.status === 'needs_ocr')
              .map(page => page.pageNumber),
          }
        : {}),
    });
    const stopBudget = budget.start();
    try {
      const recognition = await recognizeDocumentPages({
        document: original,
        parser,
        route: frozenRoute,
        generation: id,
        signal: controller.signal,
        isCurrent: () => current(id),
        shouldPause: () => pauseRequested,
        recognize: deps.recognize,
        now,
        onProgress: document => {
          if (!current(id)) return;
          update({
            completedPages: document.pages.filter(
              item => item.status !== 'needs_ocr'
            ).length,
            document,
          });
        },
      });
      ocrDurationMs += recognition.durationMs;
      update({ ocrDurationMs });
      if (!current(id) || recognition.status === 'cancelled') return;
      if (recognition.status === 'paused') {
        pauseRequested = false;
        update({
          phase: 'paused',
          pausedStage: 'ocr',
          pauseRequested: false,
          document: recognition.document,
        });
        return;
      }
      if (!current(id)) return;
      update({
        document: recognition.document,
        failedPages: recognition.failedPages,
      });
      if (recognition.failedPages.length) {
        update({ phase: 'partial' });
        deps.notify('document_partial');
      } else await commit(id, recognition.document);
    } finally {
      stopBudget();
    }
  };
  const start = async (
    value: DocumentInput,
    pageOcr?: { pageNumbers: number[]; baseline: DocumentExtraction }
  ) => {
    controller.abort();
    release();
    controller = new AbortController();
    const id = ++generation;
    budget.reset();
    const stopBudget = budget.start();
    let budgetActive = true;
    const stopBudgetOnce = () => {
      if (!budgetActive) return;
      budgetActive = false;
      stopBudget();
    };
    if (!pageOcr) {
      parseDurationMs = 0;
      ocrDurationMs = 0;
    }
    input = value;
    frozenRoute = undefined;
    pauseRequested = false;
    state = {
      phase: 'parsing',
      fileName: value.name,
      encoding: state.encoding,
      canReRecognizePages: false,
      pauseRequested: false,
      parseDurationMs,
      ocrDurationMs,
    };
    update({});
    parser = deps.createParser();
    try {
      const parseStartedAt = now();
      let parsed: DocumentExtraction;
      try {
        parsed = await parser.parse(value, {
          signal: controller.signal,
          encoding: state.encoding,
        });
      } finally {
        if (current(id)) {
          parseDurationMs += Math.max(0, now() - parseStartedAt);
          update({ parseDurationMs });
        }
      }
      if (!current(id)) return;
      const result = pageOcr
        ? markDocumentPagesForOcr(pageOcr.baseline, pageOcr.pageNumbers)
        : parsed;
      update({
        document: result,
        totalPages: result.pages.length,
        completedPages: result.pages.filter(page => page.status !== 'needs_ocr')
          .length,
        ocrTargetPages: result.pages
          .filter(page => page.status === 'needs_ocr')
          .map(page => page.pageNumber),
        failedPages: [],
      });
      if (result.pages.some(page => page.status === 'needs_ocr')) {
        const route = deps.getOcrRoute();
        if (route?.source === 'local') {
          // 中文：就绪的本地模型免费且离线，直接识别，不显示多余确认状态。
          offeredRoute = freezeAiCapabilityRoute(route);
          frozenRoute = offeredRoute;
          // 中文：结束解析计时段，再由 OCR 计时段接续同一累计预算。
          stopBudgetOnce();
          await runOcr(frozenRoute);
        } else waitForOcr(route);
      } else await commit(id, result);
    } catch (error) {
      if (current(id)) {
        // 中文：重识别解析失败时维持旧业务草稿，状态只展示错误和重试。
        fail(getDocumentImportFailureReason(error));
        release();
      }
    } finally {
      stopBudgetOnce();
    }
  };
  const continueOcr = async () => {
    if (
      !state.document ||
      !parser ||
      !['waiting_ocr', 'partial', 'paused'].includes(state.phase)
    )
      return;
    await runOcr();
  };
  const resume = async () => {
    if (state.phase !== 'paused') return;
    if (state.pausedStage === 'parsing' && input) {
      await start(input);
      return;
    }
    if (state.pausedStage === 'ocr') await continueOcr();
  };
  const remove = () => {
    generation += 1;
    controller.abort();
    release();
    input = undefined;
    offeredRoute = null;
    frozenRoute = undefined;
    pauseRequested = false;
    state = { phase: 'idle' };
    update({});
  };
  return {
    start,
    continueOcr,
    cancel,
    pause,
    resume,
    remove,
    invalidate: cancel,
    retry: async encoding => {
      if (state.phase === 'partial') {
        await continueOcr();
        return;
      }
      if (!input) return;
      if (encoding) state = { ...state, encoding };
      await start(input);
    },
    requestOcrPages: async pageRange => {
      const request = resolveDocumentPageOcrRequest({
        baseline: state.document,
        input,
        phase: state.phase,
        canReRecognizePages: state.canReRecognizePages,
        pageRange,
        totalPages: state.totalPages ?? state.document?.pages.length ?? 0,
      });
      if (request) await start(request.input, request.pageOcr);
    },
    acceptPartial: async () => {
      if (state.phase === 'partial' && state.document)
        await commit(generation, state.document);
    },
    getState: () => state,
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
