// Effect bindings for interview coordinator orchestration.

import type { SttTranscriptSegmentIdentity } from 'shared/stt/types';
import type { InterviewProductStatus } from '../../../types/InterviewApplicationTypes';

export const createCoordinatorEffectBindings = (input: {
  setProductStatusOverride: (status?: InterviewProductStatus) => void;
  setLastAutoTriggeredFinalText: (value: string | null) => void;
  resetAutoTriggeredFinal: () => void;
  onSttPartial: (
    text: string,
    /** 中文：partial 所属的通用分段身份。 */
    options?: { segmentIdentity?: SttTranscriptSegmentIdentity }
  ) => void;
  onSttFinal: (
    text: string,
    /** 中文：final 所属的通用分段身份。 */
    options?: { segmentIdentity?: SttTranscriptSegmentIdentity }
  ) => void;
  onSttError: (error: unknown) => void;
}) => {
  return {
    setProductStatusOverride: input.setProductStatusOverride,
    setLastAutoTriggeredFinalText: input.setLastAutoTriggeredFinalText,
    resetAutoTriggeredFinal: input.resetAutoTriggeredFinal,
    onSttPartial: input.onSttPartial,
    onSttFinal: input.onSttFinal,
    onSttError: input.onSttError,
  };
};
