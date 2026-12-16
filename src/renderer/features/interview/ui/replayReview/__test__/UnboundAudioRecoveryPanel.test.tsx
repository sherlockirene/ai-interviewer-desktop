// @vitest-environment jsdom
// 未绑定音频恢复入口的交互测试。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnboundAudioRecoveryPanel } from '../UnboundAudioRecoveryPanel';

const roots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
});

describe('UnboundAudioRecoveryPanel', () => {
  it('requests rebinding the selected segment to the current card', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const onOverlayAction = vi.fn();
    act(() => {
      root.render(
        <UnboundAudioRecoveryPanel
          cardId="card-1"
          segments={[
            {
              segmentId: 'segment-1',
              audioParty: 'local',
              semanticRole: 'candidate_answer_source',
              reason: 'missing_active_card',
              durationSec: 12,
              effectiveSpeechSec: 8,
              storageRef: 'audio://segment-1',
              capturedAt: 100,
              unboundAt: 110,
              captureConfig: {},
            },
          ]}
          onOverlayAction={onOverlayAction}
        />
      );
    });

    const button = [...container.querySelectorAll('button')].find(
      item => item.textContent === '绑定到当前卡片'
    );
    expect(container.textContent).toContain('待恢复音频');
    expect(
      container.querySelector('[data-unbound-audio-segment-id="segment-1"]')
    ).not.toBeNull();
    act(() => button?.click());
    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'REBIND_UNBOUND_AUDIO_SEGMENT',
      cardId: 'card-1',
      segmentId: 'segment-1',
    });
  });

  it('allows previewing, pausing, and deleting an unbound segment', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const onOverlayAction = vi.fn();
    const segment = {
      segmentId: 'segment-preview',
      audioParty: 'remote' as const,
      semanticRole: 'question_source' as const,
      reason: 'missing_active_card' as const,
      durationSec: 9,
      effectiveSpeechSec: 4,
      storageRef: 'audio://segment-preview',
      capturedAt: 100,
      unboundAt: 110,
      captureConfig: {},
    };
    act(() => {
      root.render(
        <UnboundAudioRecoveryPanel
          cardId="card-1"
          segments={[segment]}
          playbackStateBySegmentId={{
            'segment-preview': { status: 'playing', progress: 0.4 },
          }}
          onOverlayAction={onOverlayAction}
        />
      );
    });

    const playButton = container.querySelector(
      'button[aria-label="播放待恢复音频"]'
    );
    const pauseButton = container.querySelector(
      'button[aria-label="暂停待恢复音频"]'
    );
    const deleteButton = container.querySelector(
      'button[aria-label="删除待恢复音频"]'
    );
    expect(playButton).not.toBeNull();
    expect(pauseButton).not.toBeNull();
    expect(deleteButton).not.toBeNull();
    expect(container.textContent).toContain('有效 4s');
    expect(container.textContent).toContain('原始 9s');
    expect(
      (container.querySelector('[data-unbound-audio-progress]') as HTMLElement)
        .style.width
    ).toBe('40%');

    act(() => playButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onOverlayAction).toHaveBeenLastCalledWith({
      type: 'PLAY_AUDIO_BINDING',
      segment,
    });
    act(() => pauseButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onOverlayAction).toHaveBeenLastCalledWith({
      type: 'PAUSE_AUDIO_BINDING',
      segment,
    });
    act(() => deleteButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onOverlayAction).toHaveBeenLastCalledWith({
      type: 'DELETE_UNBOUND_AUDIO_SEGMENT',
      segment,
    });
  });

  it('shows sub-second playable duration instead of rounding it to zero', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <UnboundAudioRecoveryPanel
          cardId="card-1"
          segments={[
            {
              segmentId: 'segment-short',
              audioParty: 'local',
              semanticRole: 'question_source',
              reason: 'missing_active_card',
              durationSec: 13,
              effectiveSpeechSec: 0.29,
              storageRef: 'audio://segment-short',
              capturedAt: 100,
              unboundAt: 110,
              captureConfig: {},
            },
          ]}
          onOverlayAction={vi.fn()}
        />
      );
    });

    expect(container.textContent).toContain('有效 0.3s');
    expect(container.textContent).toContain('原始 13s');
  });

  it('keeps processing failure visible and recoverable', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const onOverlayAction = vi.fn();
    act(() => {
      root.render(
        <UnboundAudioRecoveryPanel
          cardId="card-2"
          segments={[
            {
              segmentId: 'segment-error',
              audioParty: 'remote',
              semanticRole: 'question_source',
              reason: 'missing_active_card',
              durationSec: 5,
              effectiveSpeechSec: 0,
              storageRef: 'audio://segment-error',
              capturedAt: 100,
              unboundAt: 110,
              captureConfig: {},
              processingState: {
                status: 'error',
                errorCode: 'vad_processing_failed',
              },
            },
          ]}
          onOverlayAction={onOverlayAction}
        />
      );
    });

    expect(container.textContent).toContain('处理失败');
    const bindButton = [...container.querySelectorAll('button')].find(
      item => item.textContent === '绑定到当前卡片'
    );
    act(() => bindButton?.click());
    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'REBIND_UNBOUND_AUDIO_SEGMENT',
      cardId: 'card-2',
      segmentId: 'segment-error',
    });
  });
});
