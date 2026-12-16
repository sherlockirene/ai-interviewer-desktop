// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from 'i18n';
import type { AudioBindingSegment } from 'renderer/application/domain/replay/audioBindings';
import { CardAudioBindingsSummary } from '../CardAudioBindingsSummary';

const createSegment = (
  overrides: Partial<AudioBindingSegment>
): AudioBindingSegment => ({
  segmentId: 'audio-segment',
  audioParty: 'local',
  semanticRole: 'candidate_answer_source',
  durationSec: 5,
  effectiveSpeechSec: 3,
  storageRef: '/tmp/local.wav',
  capturedAt: 10,
  boundAt: 20,
  captureConfig: { mode: 'device' },
  ...overrides,
});

describe('CardAudioBindingsSummary', () => {
  it('AI 题目语音使用相同证据胶囊并提供播放、转写和删除', () => {
    const segment = createSegment({ audioParty: 'remote', semanticRole: 'question_source', captureConfig: { source: 'generated_tts' } });
    const play = vi.fn(), transcribe = vi.fn(), remove = vi.fn();
    render(<CardAudioBindingsSummary bindings={{ questionSource: [segment], candidateAnswerSource: [] }} slot="questionSource" onPlayAudioBinding={play} onTranscribeAudioBinding={transcribe} onDeleteAudioBinding={remove} />);
    expect(screen.getByText('AI 朗读')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '播放问题音频 1' }));
    fireEvent.click(screen.getByRole('button', { name: '转写这段问题音频' }));
    fireEvent.click(screen.getByRole('button', { name: '删除问题音频 1' }));
    expect(play).toHaveBeenCalledWith(segment);
    expect(transcribe).toHaveBeenCalledWith('questionSource', segment);
    expect(remove).toHaveBeenCalledWith('questionSource', segment);
  });
  it('实时录音时禁止文件转写并在界面说明原因', () => {
    const segment = createSegment({});
    render(<CardAudioBindingsSummary bindings={{questionSource: [], candidateAnswerSource: [segment]}} slot="candidateAnswerSource" sttStatus="listening" onTranscribePendingAudioBindings={vi.fn()} />);
    expect(screen.getByText('请先停止实时语音识别')).toBeTruthy();
    expect((screen.getByRole('button', {name: '一键转写全部回答音频'}) as HTMLButtonElement).disabled).toBe(true);
  });
  it('缺少文件转写服务时显示可理解的失败原因', () => {
    const segment = createSegment({});
    render(<CardAudioBindingsSummary bindings={{questionSource: [], candidateAnswerSource: [segment]}} slot="candidateAnswerSource" transcriptionState={{status:'error', operation:'transcribe', slot:'candidateAnswerSource', segmentId:segment.segmentId, completedSegments:0, totalSegments:1, errorCode:'provider_not_configured'}} />);
    expect(screen.getByText('未配置可用的音频文件转写服务')).toBeTruthy();
  });
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN');
  });

  afterEach(() => {
    cleanup();
  });

  it('shows per-slot audio evidence stats and exposes playback actions', () => {
    const questionSegment = createSegment({
      segmentId: 'question-audio-1',
      audioParty: 'local',
      semanticRole: 'question_source',
      effectiveSpeechSec: 2.4,
      storageRef: '/tmp/question.wav',
    });
    const answerSegment = createSegment({
      segmentId: 'answer-audio-1',
      audioParty: 'remote',
      semanticRole: 'candidate_answer_source',
      effectiveSpeechSec: 3.2,
      removedSilenceMs: 6_000,
      speechSegmentsCount: 2,
      vadEngine: 'energy',
      compactEnabled: true,
      storageRef: '/tmp/answer.wav',
    });
    const onPlayAudioBinding = vi.fn();

    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [questionSegment],
          candidateAnswerSource: [answerSegment],
        }}
        onPlayAudioBinding={onPlayAudioBinding}
      />
    );

    const summaryText =
      screen.getByTestId('card-audio-bindings-summary').textContent ?? '';

    expect(summaryText).toContain('问题音频 1 段 · 有效 2s');
    expect(summaryText).toContain('回答音频 1 段 · 有效 3s');
    expect(summaryText).toContain('移除静音 6s');
    expect(summaryText).toContain('语音活动检测：能量法');
    expect(screen.getByText('本机')).toBeTruthy();
    expect(screen.getByText('对方')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '播放问题音频 1' }));
    fireEvent.click(screen.getByRole('button', { name: '播放回答音频 1' }));

    expect(onPlayAudioBinding).toHaveBeenNthCalledWith(1, questionSegment);
    expect(onPlayAudioBinding).toHaveBeenNthCalledWith(2, answerSegment);
  });

  it('hides statistics until audio evidence is expanded', () => {
    const segment = createSegment({ removedSilenceMs: 6000, vadEngine: 'silero' });
    render(<CardAudioBindingsSummary bindings={{ questionSource: [], candidateAnswerSource: [segment] }} slot="candidateAnswerSource" onPlayAudioBinding={vi.fn()} />);
    const summary = screen.getByTestId('card-audio-bindings-summary-candidateAnswerSource');
    expect(summary.textContent).toContain('移除静音 6s');
    fireEvent.click(screen.getByRole('button', { name: '折叠回答音频证据' }));
    expect(summary.textContent).not.toContain('有效 3s');
    expect(summary.textContent).not.toContain('移除静音 6s');
    expect(summary.textContent).not.toContain('语音活动检测：Silero');
    expect(screen.queryByRole('button', { name: '播放回答音频 1' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '展开回答音频证据' }));
    expect(screen.getByRole('button', { name: '播放回答音频 1' })).toBeTruthy();
    expect(summary.textContent).toContain('移除静音 6s');
    expect(summary.textContent).toContain('语音活动检测：Silero');
  });

  it('localizes speech-detection metadata in English', async () => {
    const previousLanguage = i18n.language;
    await i18n.changeLanguage('en');
    const answerSegment = createSegment({
      semanticRole: 'candidate_answer_source',
      vadEngine: 'silero',
    });

    try {
      render(
        <CardAudioBindingsSummary
          bindings={{ questionSource: [], candidateAnswerSource: [answerSegment] }}
        />
      );

      expect(
        screen.getByTestId('card-audio-bindings-summary').textContent
      ).toContain('VAD: Silero');
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it('renders playback progress and exposes hover playback controls', () => {
    const answerSegment = createSegment({
      segmentId: 'answer-audio-1',
      semanticRole: 'candidate_answer_source',
      storageRef: '/tmp/answer.wav',
    });
    const onPlayAudioBinding = vi.fn();
    const onPauseAudioBinding = vi.fn();
    const onDeleteAudioBinding = vi.fn();

    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [answerSegment],
        }}
        playbackStateBySegmentId={{
          'answer-audio-1': {
            status: 'playing',
            progress: 0.42,
          },
        }}
        onPlayAudioBinding={onPlayAudioBinding}
        onPauseAudioBinding={onPauseAudioBinding}
        onDeleteAudioBinding={onDeleteAudioBinding}
      />
    );

    const progress = screen.getByTestId('audio-progress-answer-audio-1');
    expect(progress.getAttribute('style')).toContain('width: 42%');

    fireEvent.click(screen.getByRole('button', { name: '暂停回答音频 1' }));
    fireEvent.click(screen.getByRole('button', { name: '播放回答音频 1' }));
    fireEvent.click(screen.getByRole('button', { name: '删除回答音频 1' }));

    expect(onPauseAudioBinding).toHaveBeenCalledWith(answerSegment);
    expect(onPlayAudioBinding).toHaveBeenCalledWith(answerSegment);
    expect(onDeleteAudioBinding).toHaveBeenCalledWith(
      'candidateAnswerSource',
      answerSegment
    );
  });

  it('shows processing, ready, raw fallback and error states on card audio', () => {
    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [
            createSegment({
              segmentId: 'processing',
              semanticRole: 'question_source',
              processingState: { status: 'processing' },
            }),
            createSegment({
              segmentId: 'fallback',
              semanticRole: 'question_source',
              outputKind: 'raw_fallback',
            }),
          ],
          candidateAnswerSource: [
            createSegment({ segmentId: 'legacy-ready' }),
            createSegment({
              segmentId: 'error',
              processingState: {
                status: 'error',
                errorCode: 'vad_processing_failed',
              },
            }),
          ],
        }}
        onPlayAudioBinding={vi.fn()}
      />
    );

    expect(screen.getByTestId('audio-processing-processing').textContent).toBe(
      '处理中'
    );
    expect(screen.getByTestId('audio-processing-fallback').textContent).toBe(
      '原始音频'
    );
    expect(
      screen.getByTestId('audio-processing-legacy-ready').textContent
    ).toBe('已就绪');
    expect(screen.getByTestId('audio-processing-error').textContent).toBe(
      '处理失败'
    );
  });

  it('places per-segment transcription after playback actions and exposes batch transcription', () => {
    const answerSegment = createSegment({
      segmentId: 'answer-audio-1',
      semanticRole: 'candidate_answer_source',
    });
    const onTranscribeAudioBinding = vi.fn();
    const onTranscribePendingAudioBindings = vi.fn();

    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [answerSegment],
        }}
        onPlayAudioBinding={vi.fn()}
        onPauseAudioBinding={vi.fn()}
        onDeleteAudioBinding={vi.fn()}
        onTranscribeAudioBinding={onTranscribeAudioBinding}
        onTranscribePendingAudioBindings={
          onTranscribePendingAudioBindings
        }
      />
    );

    const actions = screen.getByTestId('audio-actions-answer-audio-1');
    expect(
      within(actions)
        .getAllByRole('button')
        .map(button => button.getAttribute('aria-label'))
    ).toEqual([
      '播放回答音频 1',
      '暂停回答音频 1',
      '删除回答音频 1',
      '转写这段回答音频',
    ]);
    const transcribe = screen.getByRole('button', {
      name: '转写这段回答音频',
    });
    expect(transcribe.getAttribute('title')).toBe('转写这段回答音频');
    fireEvent.click(transcribe);
    fireEvent.click(
      screen.getByRole('button', {
        name: '一键转写全部回答音频',
      })
    );

    expect(onTranscribeAudioBinding).toHaveBeenCalledWith(
      'candidateAnswerSource',
      answerSegment
    );
    expect(onTranscribePendingAudioBindings).toHaveBeenCalledWith(
      'candidateAnswerSource'
    );
  });

  it('allows cached text to be restored and ready audio to be retranscribed', () => {
    const onTranscribeAudioBinding = vi.fn();
    const onRetranscribeAudioBinding = vi.fn();
    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [
            createSegment({
              segmentId: 'ready-audio',
              transcription: {
                status: 'ready',
                providerId: 'macos',
                text: '已转写',
              },
            }),
            createSegment({
              segmentId: 'applied-audio',
              transcription: {
                status: 'ready',
                providerId: 'macos',
                text: '已写入',
                textAppliedAt: 100,
              },
            }),
          ],
        }}
        onPlayAudioBinding={vi.fn()}
        onTranscribeAudioBinding={onTranscribeAudioBinding}
        onRetranscribeAudioBinding={onRetranscribeAudioBinding}
        onTranscribePendingAudioBindings={vi.fn()}
      />
    );

    const applyLegacy = screen.getByRole('button', {
      name: '写入这段回答文本',
    });
    expect(applyLegacy).not.toHaveProperty('disabled', true);
    fireEvent.click(applyLegacy);
    expect(onTranscribeAudioBinding).toHaveBeenCalledWith(
      'candidateAnswerSource',
      expect.objectContaining({ segmentId: 'ready-audio' })
    );
    const restore = screen.getByRole('button', {
      name: '恢复这段回答文本',
    });
    expect(restore).not.toHaveProperty('disabled', true);
    fireEvent.click(restore);
    expect(onTranscribeAudioBinding).toHaveBeenCalledWith(
      'candidateAnswerSource',
      expect.objectContaining({ segmentId: 'applied-audio' })
    );

    const retranscribe = screen.getAllByRole('button', {
      name: '重新调用语音识别',
    });
    expect(retranscribe).toHaveLength(2);
    fireEvent.click(retranscribe[1] as HTMLButtonElement);
    expect(onRetranscribeAudioBinding).toHaveBeenCalledWith(
      'candidateAnswerSource',
      expect.objectContaining({ segmentId: 'applied-audio' })
    );
    expect(
      screen.getByRole('button', {
        name: '一键转写全部回答音频',
      })
    ).not.toHaveProperty('disabled', true);
  });

  it('exposes true cancellation while a segment is transcribing', () => {
    const onCancelTranscription = vi.fn();
    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [
            createSegment({
              segmentId: 'transcribing-audio',
              transcription: {
                status: 'transcribing',
                providerId: 'macos',
              },
            }),
          ],
        }}
        onPlayAudioBinding={vi.fn()}
        onTranscribeAudioBinding={vi.fn()}
        onTranscribePendingAudioBindings={vi.fn()}
        onCancelTranscription={onCancelTranscription}
        transcriptionState={{
          status: 'transcribing',
          operation: 'transcribe',
          cardId: 'card-1',
          slot: 'candidateAnswerSource',
          segmentId: 'transcribing-audio',
          completedSegments: 0,
          totalSegments: 1,
        }}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: '取消音频转写' })
    );

    expect(onCancelTranscription).toHaveBeenCalledOnce();
  });

  it('shows persisted transcription readiness in the existing capsule status slot', () => {
    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [
            createSegment({
              segmentId: 'failed-audio',
              transcription: {
                status: 'error',
                providerId: 'macos',
                errorCode: 'transcription_failed',
              },
            }),
            createSegment({
              segmentId: 'pending-audio',
              transcription: {
                status: 'ready',
                providerId: 'macos',
                text: '待写入文本',
              },
            }),
            createSegment({
              segmentId: 'applied-audio',
              transcription: {
                status: 'ready',
                providerId: 'macos',
                text: '已写入文本',
                textAppliedAt: 100,
              },
            }),
          ],
        }}
        onTranscribeAudioBinding={vi.fn()}
      />
    );

    expect(screen.getByTestId('audio-processing-failed-audio').textContent).toBe(
      '转写失败'
    );
    expect(
      screen.getByTestId('audio-processing-pending-audio').textContent
    ).toBe('待写入');
    expect(
      screen.getByTestId('audio-processing-applied-audio').textContent
    ).toBe('已写入');
  });

  it('distinguishes initial transcription from retranscription in progress', () => {
    const segment = createSegment({
      segmentId: 'active-audio',
      transcription: {
        status: 'transcribing',
        providerId: 'macos',
      },
    });
    const { rerender } = render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [segment],
        }}
        onTranscribeAudioBinding={vi.fn()}
        transcriptionState={{
          status: 'transcribing',
          operation: 'transcribe',
          cardId: 'card-1',
          slot: 'candidateAnswerSource',
          segmentId: 'active-audio',
          completedSegments: 0,
          totalSegments: 1,
        }}
      />
    );

    expect(screen.getByTestId('audio-processing-active-audio').textContent).toBe(
      '转写中'
    );

    rerender(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [segment],
        }}
        onTranscribeAudioBinding={vi.fn()}
        transcriptionState={{
          status: 'transcribing',
          operation: 'retranscribe',
          cardId: 'card-1',
          slot: 'candidateAnswerSource',
          segmentId: 'active-audio',
          completedSegments: 0,
          totalSegments: 1,
        }}
      />
    );

    expect(screen.getByTestId('audio-processing-active-audio').textContent).toBe(
      '重新转写中'
    );
  });

  it('shows retranscription failure while keeping the previous ready cache', () => {
    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [
            createSegment({
              segmentId: 'retry-audio',
              transcription: {
                status: 'ready',
                providerId: 'macos',
                text: '旧缓存仍然可用',
                textAppliedAt: 100,
                errorCode: 'provider_unavailable',
              },
            }),
          ],
        }}
        onTranscribeAudioBinding={vi.fn()}
        transcriptionState={{
          status: 'error',
          operation: 'retranscribe',
          cardId: 'card-1',
          slot: 'candidateAnswerSource',
          segmentId: 'retry-audio',
          completedSegments: 0,
          totalSegments: 1,
          errorCode: 'provider_unavailable',
        }}
      />
    );

    expect(screen.getByTestId('audio-processing-retry-audio').textContent).toBe(
      '重新转写失败'
    );
  });

  it('treats persisted transcribing state without an active task as interrupted and retryable', () => {
    render(
      <CardAudioBindingsSummary
        bindings={{
          questionSource: [],
          candidateAnswerSource: [
            createSegment({
              segmentId: 'interrupted-audio',
              transcription: {
                status: 'transcribing',
                providerId: 'macos',
              },
            }),
          ],
        }}
        onTranscribeAudioBinding={vi.fn()}
        transcriptionState={{
          status: 'idle',
          completedSegments: 0,
          totalSegments: 0,
        }}
      />
    );

    expect(
      screen.getByTestId('audio-processing-interrupted-audio').textContent
    ).toBe('转写已中断');
    expect(
      screen.getByRole('button', { name: '转写这段回答音频' })
    ).not.toHaveProperty('disabled', true);
  });
});
