// 专注复习异常生命周期的生产级 Story 展示数据。
import type { PracticeCardDisplayModel } from '../../../model/reviewPlanDisplayModels';
import {
  practiceCardBufferedReadyFixture,
  practiceCardContinuousReadyFixture,
  practiceCardReviewGeneratingFixture,
  practiceCardReviewReadyFixture,
} from './practiceCardReadyFixtures';

/** 设置中的语音能力暂不可用于复习，但手动输入不受影响。 */
export const practiceCardSpeechUnavailableFixture: PracticeCardDisplayModel = {
  ...practiceCardContinuousReadyFixture,
  speech: {
    ...practiceCardContinuousReadyFixture.speech,
    availability: 'capability_unavailable',
    captureStatus: 'unavailable',
    statusMessage: '当前语音能力暂不可用于复习，你仍可手动输入回答。',
  },
};

/** 系统没有提供可用输入设备，允许连接设备后重新检测。 */
export const practiceCardDeviceMissingFixture: PracticeCardDisplayModel = {
  ...practiceCardContinuousReadyFixture,
  speech: {
    ...practiceCardContinuousReadyFixture.speech,
    availability: 'device_missing',
    captureStatus: 'unavailable',
    devices: [],
    statusMessage: '未检测到可用输入设备，请连接麦克风后重新检测。',
  },
};

/** 非实时识别失败，但本地音频和可编辑回答均已保留。 */
export const practiceCardRecognitionFailedFixture: PracticeCardDisplayModel = {
  ...practiceCardBufferedReadyFixture,
  speech: {
    ...practiceCardBufferedReadyFixture.speech,
    recognitionStatus: 'error',
    statusMessage:
      '文字识别失败，2 段回答音频已保留；可以重试识别，也可以直接揭晓并继续复习。',
  },
};

/** 当前 Attempt 的 AI 复盘失败，但自评和保存推进保持可用。 */
export const practiceCardReviewFailedFixture: PracticeCardDisplayModel = {
  ...practiceCardReviewReadyFixture,
  attemptHistory: {
    ...practiceCardReviewReadyFixture.attemptHistory,
    items: practiceCardReviewReadyFixture.attemptHistory.items.map(
      (attempt, index) =>
        index === 0
          ? {
              ...attempt,
              review: {
                error: {
                  code: 'provider_error',
                  message: '本次 AI 复盘生成失败，不影响保存练习结果。',
                  retryable: true,
                },
                status: 'error',
              },
            }
          : attempt
    ),
  },
};

/** 用户已经完成自评，但 AI 复盘生成完成前仍禁止保存推进。 */
export const practiceCardReviewGeneratingSaveBlockedFixture: PracticeCardDisplayModel =
  {
    ...practiceCardReviewGeneratingFixture,
    rating: {
      canSubmit: true,
      selectedRating: 'good',
    },
  };

/** 实时面试 STT 正在运行，只拒绝复习录音，不主动停止实时会话。 */
export const practiceCardRealtimeSttOccupiedFixture: PracticeCardDisplayModel =
  {
    ...practiceCardContinuousReadyFixture,
    speech: {
      ...practiceCardContinuousReadyFixture.speech,
      availability: 'realtime_stt_active',
      captureStatus: 'unavailable',
      statusMessage:
        '实时面试语音转写正在运行；为避免打断面试，暂不能开始复习录音。',
    },
  };
