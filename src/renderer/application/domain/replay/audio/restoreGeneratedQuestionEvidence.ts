// 将已保存的 AI 朗读接入通用音频证据绑定。
import type { CardQuestionSpeechAsset } from 'shared/tts/cardQuestionSpeech';
import type {
  BindAudioSegmentResult,
  CapturedAudioSegmentInput,
} from '../audioBindings';

/** 迁移已有朗读资产到实时面试使用的文件和绑定格式。 */
export async function restoreGeneratedQuestionEvidence(input: {
  /** 来源会话标识。 */ sessionId: string;
  /** 来源题卡标识。 */ cardId: string;
  /** 已经存在的绑定，用于幂等恢复。 */ boundSegmentIds: string[];
  /** 按卡片读取已有朗读版本。 */ load: (
    cardId: string
  ) => Promise<CardQuestionSpeechAsset[]>;
  /** 写入现有录音文件目录。 */ save: (input: {
    assetId: string;
    audio: ArrayBuffer;
  }) => Promise<{ path: string }>;
  /** 使用原有录音绑定入口。 */ bind: (input: {
    sessionId: string;
    activeCardId: string;
    mode: 'interviewee';
    segment: CapturedAudioSegmentInput;
  }) => Promise<BindAudioSegmentResult>;
  /** 会话切换后停止恢复，避免写入错误会话。 */ isCurrent?: () => boolean;
}): Promise<void> {
  const assets = await input.load(input.cardId);
  for (const asset of assets) {
    if (input.isCurrent && !input.isCurrent()) return;
    if (input.boundSegmentIds.includes(asset.id)) continue;
    const { path } = await input.save({
      assetId: asset.id,
      audio: asset.audio.bytes,
    });
    if (input.isCurrent && !input.isCurrent()) return;
    const wav = new DataView(asset.audio.bytes);
    const bytesPerSecond = wav.byteLength >= 32 ? wav.getUint32(28, true) : 0;
    const seconds = bytesPerSecond
      ? Math.max(0, (wav.byteLength - 44) / bytesPerSecond)
      : 0;
    const result = await input.bind({
      sessionId: input.sessionId,
      activeCardId: input.cardId,
      mode: 'interviewee',
      segment: {
        segmentId: asset.id,
        audioParty: 'remote',
        durationSec: seconds,
        effectiveSpeechSec: seconds,
        storageRef: path,
        capturedAt: asset.createdAt,
        captureConfig: {
          source: 'generated_tts',
          model: asset.voice.model,
          voiceId: asset.voice.voiceId,
        },
      },
    });
    if (result.kind !== 'bound')
      throw new Error('generated_audio_binding_failed');
  }
}
