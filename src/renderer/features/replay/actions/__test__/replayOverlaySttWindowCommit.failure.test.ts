import { describe, expect, it, vi } from 'vitest';
import { commitReplaySttWindow } from '../replayOverlaySttWindowCommit';

describe('句窗发送前的失败保护', () => {
  it('支持公共收尾的连续会话手动发送也收尾，避免下一题重复上一题', async () => {
    const finalizeCurrentTurn = vi.fn().mockResolvedValue('第一题');
    const outcome = await commitReplaySttWindow({
      getSttSessionMode: () => 'continuous_stream',
      sttController: { getState: () => ({ status: 'listening' }) },
      sttCoordinator: { commitWindowNow: vi.fn(), finalizeCurrentTurn, canFinalizeCurrentTurn: () => true },
      sessionId: 'session', finalizeIfSupported: true,
    });
    expect(outcome.text).toBe('第一题');
    expect(finalizeCurrentTurn).toHaveBeenCalledOnce();
  });
  it('自动实时问题使用明确收尾能力，不将 partial 当成最终问题', async () => {
    const finalizeCurrentTurn = vi.fn().mockResolvedValue('确认后的最终问题');
    const onResetTranscript = vi.fn();
    const outcome = await commitReplaySttWindow({
      getSttSessionMode: () => 'continuous_stream',
      sttController: { getState: () => ({ status: 'listening' }) },
      sttCoordinator: { commitWindowNow: vi.fn(), finalizeCurrentTurn },
      sessionId: 'session', onResetTranscript, requireFinalizedTurn: true,
    });
    expect(outcome.text).toBe('确认后的最终问题');
    expect(finalizeCurrentTurn).toHaveBeenCalledOnce();
    expect(onResetTranscript).not.toHaveBeenCalled();
  });
  it('实时路线不提供收尾能力时不提交不完整问题', async () => {
    const onFailure = vi.fn();
    const outcome = await commitReplaySttWindow({
      getSttSessionMode: () => 'continuous_stream',
      sttController: { getState: () => ({ status: 'listening' }) },
      sttCoordinator: { commitWindowNow: vi.fn() },
      sessionId: 'session', onFailure, requireFinalizedTurn: true,
    });
    expect(outcome.failed).toBe(true);
    expect(onFailure).toHaveBeenCalledWith('unsupported');
  });
  it('运行中服务拒绝收尾时报告不支持而不是建议反复重试', async () => {
    const onFailure = vi.fn();
    await commitReplaySttWindow({
      getSttSessionMode: () => 'continuous_stream',
      sttController: { getState: () => ({ status: 'listening' }) },
      sttCoordinator: { commitWindowNow: vi.fn(), finalizeCurrentTurn: vi.fn().mockRejectedValue({ reason: 'stt_turn_finalization_unsupported' }) },
      sessionId: 'session', onFailure, requireFinalizedTurn: true,
    });
    expect(onFailure).toHaveBeenCalledWith('unsupported');
  });
  it.each([undefined, new Error('transcription failed')])('识别失败保留转写并明确阻止继续发送', async result => {
    const setCommitFailed = vi.fn();
    const onResetTranscript = vi.fn();
    const onFailure = vi.fn();
    const commitWindowNow = result instanceof Error
      ? vi.fn().mockRejectedValue(result)
      : vi.fn().mockResolvedValue(result);
    const outcome = await commitReplaySttWindow({
      getSttSessionMode: () => 'sentence_window_commit',
      sttController: { getState: () => ({ status: 'listening', windowBufferedSec: 2 }), setCommitFailed },
      sttCoordinator: { commitWindowNow }, sessionId: 'session', onResetTranscript, onFailure,
    });
    expect(outcome).toMatchObject({ failed: true });
    expect(setCommitFailed).toHaveBeenLastCalledWith(true);
    expect(onResetTranscript).not.toHaveBeenCalled();
    expect(onFailure).toHaveBeenCalledOnce();
  });
});
