import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';

import {
  isPreloadInterviewReplayAvailable,
  PreloadInterviewReplayFacade,
} from '../preload/PreloadInterviewReplayFacade';

describe('PreloadInterviewReplayFacade', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    vi.stubGlobal('window', originalWindow);
  });

  it('桥接缺失时会话列表读取失败，不把故障当作空列表', async () => {
    vi.stubGlobal('window', { App: undefined });
    const facade = new PreloadInterviewReplayFacade();
    await expect(facade.listSessions()).rejects.toThrow('interview_replay_bridge_unavailable');
    const service = new InterviewReplayService({ facade });
    await service.loadSessions();
    expect(service.getViewState().status).toBe('error');
  });

  it('reports unavailable until the complete replay persistence bridge exists', () => {
    vi.stubGlobal('window', { App: {} });
    expect(isPreloadInterviewReplayAvailable()).toBe(false);

    vi.stubGlobal('window', {
      App: {
        interviewReplay: {
          listSessions: vi.fn(),
          upsertSession: vi.fn(),
          deleteSession: vi.fn(),
          listCards: vi.fn(),
          upsertCard: vi.fn(),
          deleteCard: vi.fn(),
        },
      },
    });
    expect(isPreloadInterviewReplayAvailable()).toBe(true);
  });

  it('keeps AI result metadata in fallback upsertCard result when preload bridge missing', async () => {
    vi.stubGlobal('window', {
      App: {},
    });

    const facade = new PreloadInterviewReplayFacade();
    const result = await facade.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q1',
      createdAt: 1,
      summary: '',
      keyPoints: [],
      explanation: '',
      reasoning: 'Reasoning fallback',
      model: 'deepseek-flash',
      performance: {
        totalDurationMs: 10,
        streamDeltaCount: 1,
        streamFallbackOccurred: false,
      },
    });

    expect(result.reasoning).toBe('Reasoning fallback');
    expect(result.model).toBe('deepseek-flash');
    expect(result.performance).toEqual({
      totalDurationMs: 10,
      streamDeltaCount: 1,
      streamFallbackOccurred: false,
    });
  });

  it('cancels stale card detail request when signal aborts', async () => {
    const getCardDetail = vi.fn(async () => {
      return {
        cardId: 'card-1',
        interviewId: 'session-1',
      };
    });
    const cancelCardDetail = vi.fn(async () => undefined);
    vi.stubGlobal('window', {
      App: {
        interviewReplay: {
          getCardDetail,
          cancelCardDetail,
        },
      },
    });

    const facade = new PreloadInterviewReplayFacade();
    const controller = new AbortController();
    const promise = facade.getCardDetail('session-1', 'card-1', {
      signal: controller.signal,
    });
    controller.abort();
    await promise;

    expect(getCardDetail).toHaveBeenCalledTimes(1);
    expect(cancelCardDetail).toHaveBeenCalledTimes(1);
  });

  it('uses full card preload list only through export-specific facade method', async () => {
    const listCards = vi.fn(async () => [
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Q1',
        summary: 'Full answer',
        createdAt: 1,
      },
    ]);
    vi.stubGlobal('window', {
      App: {
        interviewReplay: {
          listCards,
        },
      },
    });

    const facade = new PreloadInterviewReplayFacade();
    const result = await facade.listFullCardsForExport('session-1', {
      query: 'rag',
    });

    expect(listCards).toHaveBeenCalledWith('session-1', { query: 'rag' });
    expect(result[0].summary).toBe('Full answer');
  });

  it('forwards deleteCard through preload replay api', async () => {
    const deleteCard = vi.fn(async () => true);
    vi.stubGlobal('window', {
      App: {
        interviewReplay: {
          deleteCard,
        },
      },
    });

    const facade = new PreloadInterviewReplayFacade();
    await expect(facade.deleteCard('session-1', 'card-1')).resolves.toBe(
      true
    );

    expect(deleteCard).toHaveBeenCalledWith('session-1', 'card-1');
  });

  it('returns false when deleteCard bridge is missing', async () => {
    vi.stubGlobal('window', { App: { interviewReplay: {} } });

    const facade = new PreloadInterviewReplayFacade();

    await expect(facade.deleteCard('session-1', 'card-1')).resolves.toBe(
      false
    );
  });
});
