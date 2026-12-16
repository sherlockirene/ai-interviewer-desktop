// 五张详情缓存属于读取边界；所有 facade 实例共享同一桥接的失效规则。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreloadInterviewReplayFacade } from '../preload/PreloadInterviewReplayFacade';

afterEach(() => vi.unstubAllGlobals());

const setup = () => {
  const api = {
    getCardDetail: vi.fn(async (interviewId: string, cardId: string) => ({
      interviewId, cardId, summary: 'persisted',
    })),
    updateCard: vi.fn(async () => null),
    cancelCardDetail: vi.fn(),
  };
  vi.stubGlobal('window', { App: { interviewReplay: api } });
  return { api, facade: new PreloadInterviewReplayFacade() };
};

describe('five-card detail cache', () => {
  it('跨会话只保存最近五张卡片，并按访问更新 LRU 顺序', async () => {
    const { api, facade } = setup();
    for (let n = 1; n <= 5; n++) await facade.getCardDetail(`s${n}`, `c${n}`);
    await facade.getCardDetail('s1', 'c1');
    expect(api.getCardDetail).toHaveBeenCalledTimes(5);
    await facade.getCardDetail('s6', 'c6');
    await facade.getCardDetail('s1', 'c1');
    expect(api.getCardDetail).toHaveBeenCalledTimes(6);
    await facade.getCardDetail('s2', 'c2');
    expect(api.getCardDetail).toHaveBeenCalledTimes(7);
  });

  it('同一桥接的另一 facade 写入后失效对应卡片', async () => {
    const { api, facade } = setup();
    await facade.getCardDetail('s1', 'c1');
    await new PreloadInterviewReplayFacade().updateCard('s1', 'c1', { summary: 'changed' });
    await facade.getCardDetail('s1', 'c1');
    expect(api.getCardDetail).toHaveBeenCalledTimes(2);
    await facade.getCardDetail('s1', 'c1');
    expect(api.getCardDetail).toHaveBeenCalledTimes(2);
  });

  it('取消后的详情不进入缓存', async () => {
    const { api, facade } = setup();
    const controller = new AbortController();
    const reading = facade.getCardDetail('s1', 'c1', { signal: controller.signal });
    controller.abort();
    await reading;
    await facade.getCardDetail('s1', 'c1');
    expect(api.getCardDetail).toHaveBeenCalledTimes(2);
  });

  it('写入之前发出的旧读取不能重新填充缓存', async () => {
    const { api, facade } = setup();
    let finish!: (value: { interviewId: string; cardId: string; summary: string }) => void;
    api.getCardDetail.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const oldRead = facade.getCardDetail('s1', 'c1');
    await facade.updateCard('s1', 'c1', { summary: 'new' });
    finish({ interviewId: 's1', cardId: 'c1', summary: 'old' });
    await oldRead;
    await facade.getCardDetail('s1', 'c1');
    expect(api.getCardDetail).toHaveBeenCalledTimes(2);
  });

  it('取消的请求即使命中已有缓存也不返回详情', async () => {
    const { api, facade } = setup();
    await facade.getCardDetail('s1', 'c1');
    const controller = new AbortController();
    controller.abort();
    expect(await facade.getCardDetail('s1', 'c1', { signal: controller.signal })).toBeNull();
    expect(api.getCardDetail).toHaveBeenCalledTimes(1);
  });
});
