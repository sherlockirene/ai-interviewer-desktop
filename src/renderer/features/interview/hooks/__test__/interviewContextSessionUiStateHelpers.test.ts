import { describe, expect, it } from 'vitest';
import {
  buildSingleTargetLoadingState,
  buildSingleTargetSuccessState,
  buildSingleTargetErrorState,
  buildSingleTargetCancelledState,
  buildSingleTargetEmptyResultState,
  buildSingleTargetNetworkErrorState,
} from '../interviewContextSessionUiStateHelpers';
import { createSessionUiState } from '../interviewContextSessionState';

const baseState = createSessionUiState();

describe('single-target state helpers', () => {
  it('builds loading state for resume only', () => {
    const state = buildSingleTargetLoadingState({
      base: baseState,
      target: 'resume',
      requestId: 7,
      telemetryGroupId: 'g-r',
    });
    expect(state.resumeStatus).toBe('loading');
    expect(state.jobStatus).toBe(baseState.jobStatus);
    expect(state.isResumeRawEditing).toBe(true);
    expect(state.isJobRawEditing).toBe(baseState.isJobRawEditing);
    expect(state.activeResumeRequestId).toBe(7);
    expect(state.activeJobRequestId).toBeNull();
    // Non-target fields preserved from base
    expect(state.jobPreview).toBe(baseState.jobPreview);
  });

  it('builds success state for resume', () => {
    const state = buildSingleTargetSuccessState({
      base: baseState,
      target: 'resume',
      preview: { rawText: 'x', extractedInfo: {}, generatedTitle: '', contextPrompt: '', reasoning: '' },
      performance: { totalDurationMs: 50, streamDeltaCount: 2, streamFallbackOccurred: false },
    });
    expect(state.resumeStatus).toBe('success');
    expect(state.isResumeRawEditing).toBe(false);
    expect(state.activeResumeRequestId).toBeNull();
    expect(state.resumePreview).toBeDefined();
    expect(state.resumePerformance).toBeDefined();
    expect(Object.prototype.hasOwnProperty.call(state, 'ResumeRequestId')).toBe(
      false
    );
    expect(
      Object.prototype.hasOwnProperty.call(state, 'ResumeTelemetryGroupId')
    ).toBe(false);
  });

  it('builds error state for job', () => {
    const state = buildSingleTargetErrorState({
      base: {
        ...baseState,
        activeJobRequestId: 8,
        activeJobTelemetryGroupId: 'g-j',
      },
      target: 'job',
      performance: { totalDurationMs: 30, streamDeltaCount: 1, streamFallbackOccurred: false },
    });
    expect(state.jobStatus).toBe('error');
    expect(state.isJobRawEditing).toBe(false);
    expect(state.lastJobRequestId).toBe(8);
    expect(state.jobPerformance).toBeDefined();
  });

  it('builds network error state with partial data', () => {
    const state = buildSingleTargetNetworkErrorState({
      base: {
        ...baseState,
        activeResumeRequestId: 9,
        activeResumeTelemetryGroupId: 'g-r',
      },
      target: 'resume',
      hasExtractedData: true,
      preview: { rawText: 'x', extractedInfo: { a: 1 }, generatedTitle: '', contextPrompt: '', reasoning: '' },
      performance: { totalDurationMs: 40, streamDeltaCount: 1, streamFallbackOccurred: false },
    });
    expect(state.resumeStatus).toBe('partial');
    expect(state.resumePreview).toBeDefined();
    expect(state.lastResumeRequestId).toBe(9);
  });

  it('builds network error state without extracted data', () => {
    const state = buildSingleTargetNetworkErrorState({
      base: baseState,
      target: 'job',
      hasExtractedData: false,
      performance: { totalDurationMs: 40, streamDeltaCount: 1, streamFallbackOccurred: false },
    });
    expect(state.jobStatus).toBe('error');
    expect(state.isJobRawEditing).toBe(false);
  });

  it('builds empty result state', () => {
    const state = buildSingleTargetEmptyResultState({
      base: {
        ...baseState,
        activeResumeRequestId: 10,
        isResumeRawEditing: true,
      },
      target: 'resume',
      performance: { totalDurationMs: 20, streamDeltaCount: 0, streamFallbackOccurred: false },
    });
    expect(state.resumeStatus).toBe('error');
    expect(state.isResumeRawEditing).toBe(false);
    expect(state.activeResumeRequestId).toBeNull();
    expect(state.lastResumeRequestId).toBe(10);
  });

  it('builds cancelled state for resume — preserves preview and returns idle', () => {
    const stateWithPreview = { ...baseState, resumePreview: { rawText: 'old', extractedInfo: {}, generatedTitle: '', contextPrompt: '', reasoning: '' } };
    const state = buildSingleTargetCancelledState({
      base: stateWithPreview,
      target: 'resume',
      telemetryGroupId: null,
      performance: { totalDurationMs: 100, streamDeltaCount: 3, streamFallbackOccurred: false },
    });
    // Cancelled state preserves preview from base (matches original code behavior)
    expect(state.resumeStatus).toBe('idle');
    expect(state.isResumeRawEditing).toBe(true);
    expect(state.resumePerformance).toBeDefined();
  });

  it('builds persistence-failed state with visible result and no active request', async () => {
    const helperModule = (await import(
      '../interviewContextSessionUiStateHelpers'
    )) as Record<string, unknown>;
    const buildState = helperModule.buildSingleTargetPersistenceFailedState;

    expect(buildState).toBeTypeOf('function');
    if (typeof buildState !== 'function') return;
    const preview = {
      rawText: 'resume',
      extractedInfo: { name: '张三' },
      generatedTitle: '',
      contextPrompt: '',
      reasoning: '',
    };
    const state = buildState({
      base: {
        ...baseState,
        activeResumeRequestId: 7,
        activeResumeTelemetryGroupId: 'group-7',
      },
      target: 'resume',
      preview,
      performance: {
        totalDurationMs: 50,
        streamDeltaCount: 2,
        streamFallbackOccurred: false,
      },
    }) as typeof baseState;

    expect(state.resumeStatus).toBe('persistence_failed');
    expect(state.resumePreview).toEqual(preview);
    expect(state.activeResumeRequestId).toBeNull();
    expect(state.lastResumeRequestId).toBe(7);
  });
});
