import { describe, expect, it } from 'vitest';

import { resolveSttPresentationPolicy } from '../sttPresentationPolicy';

describe('resolveSttPresentationPolicy', () => {
  it('一句话识别将转写显示在问题输入区并保留音频捕获面板', () => {
    expect(resolveSttPresentationPolicy('unary')).toEqual({
      inlinePartial: true,
      showTranscriptOverlay: false,
      showMicIndicator: false,
      showAudioCapturePanel: true,
    });
  });

  it('本地会话执行形态使用行内实时展示', () => {
    expect(resolveSttPresentationPolicy('local_session')).toEqual({
      inlinePartial: true,
      showTranscriptOverlay: false,
      showMicIndicator: true,
      showAudioCapturePanel: false,
    });
  });

  it('云端长连接执行形态不进入按次转写浮层', () => {
    expect(resolveSttPresentationPolicy('streaming')).toEqual({
      inlinePartial: true,
      showTranscriptOverlay: false,
      showMicIndicator: true,
      showAudioCapturePanel: false,
    });
  });
});
