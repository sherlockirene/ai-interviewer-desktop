// Tests for InterviewStrategyManager defaulting and mode transitions.
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_AI_REQUEST_TIMEOUT_MS,
  DEFAULT_QUESTION_FORMAT_STRATEGY,
  DEFAULT_STT_AUTO_COMMIT,
} from '../../state/interviewState';
import { InterviewStrategyManager } from '../strategy/interviewStrategyManager';

const createDeps = (status: 'idle' | 'listening' = 'idle') => {
  const startStreaming = vi.fn();
  const stopStreaming = vi.fn().mockResolvedValue(undefined);
  return {
    deps: {
      sttController: { getState: () => ({ status }) },
      startStreaming,
      stopStreaming,
    },
    startStreaming,
    stopStreaming,
  };
};

describe('InterviewStrategyManager', () => {
  it('uses default values when options are omitted', () => {
    const { deps } = createDeps();
    const manager = new InterviewStrategyManager({}, deps);

    expect(manager.getSttStreamingMode()).toBe('batch_only');
    expect(manager.getAiTriggerStrategy()).toBe('manual_only');
    expect(manager.getSttAutoCommitConfig()).toEqual(DEFAULT_STT_AUTO_COMMIT);
    expect(manager.getQuestionFormatStrategy()).toBe(
      DEFAULT_QUESTION_FORMAT_STRATEGY
    );
    expect(manager.getAiRequestTimeoutMs()).toBe(DEFAULT_AI_REQUEST_TIMEOUT_MS);
  });

  it('updates strategy values via setters', () => {
    const { deps } = createDeps();
    const manager = new InterviewStrategyManager({}, deps);

    manager.setAiTriggerStrategy('auto_on_final');
    manager.setSttAutoCommitConfig({ silenceMs: 1200, minChars: 10 });
    manager.setQuestionFormatStrategy('structured');
    manager.setAiRequestTimeoutMs(3500);

    expect(manager.getAiTriggerStrategy()).toBe('auto_on_final');
    expect(manager.getSttAutoCommitConfig()).toEqual({
      silenceMs: 1200,
      minChars: 10,
    });
    expect(manager.getQuestionFormatStrategy()).toBe('structured');
    expect(manager.getAiRequestTimeoutMs()).toBe(3500);
  });

  it('stops streaming when switching to batch_only', () => {
    const { deps, stopStreaming } = createDeps();
    const manager = new InterviewStrategyManager(
      { sttStreamingMode: 'streaming_only' },
      deps
    );

    manager.setSttStreamingMode('batch_only');

    expect(stopStreaming).toHaveBeenCalledTimes(1);
  });

  it('starts streaming when switching to streaming mode while listening', () => {
    const { deps, startStreaming } = createDeps('listening');
    const manager = new InterviewStrategyManager(
      { sttStreamingMode: 'batch_only' },
      deps
    );

    manager.setSttStreamingMode('streaming_only');

    expect(startStreaming).toHaveBeenCalledTimes(1);
  });

  it('does nothing when streaming mode is unchanged', () => {
    const { deps, startStreaming, stopStreaming } = createDeps('listening');
    const manager = new InterviewStrategyManager(
      { sttStreamingMode: 'batch_only' },
      deps
    );

    manager.setSttStreamingMode('batch_only');

    expect(startStreaming).not.toHaveBeenCalled();
    expect(stopStreaming).not.toHaveBeenCalled();
  });
});
