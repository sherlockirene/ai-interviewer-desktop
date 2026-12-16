import type {
  SileroVadAnalyzeInput,
  SileroVadAnalyzeResult,
} from 'lib/audio-core/vad/providers/silero/sileroVadEngine';

export const SILERO_BRIDGE_REQUEST_EVENT = 'app:silero-vad:request';
export const SILERO_BRIDGE_RESPONSE_EVENT = 'app:silero-vad:response';

export type SileroBridgeRequest = {
  requestId: string;
  payload: Omit<SileroVadAnalyzeInput, 'validateAssets'>;
  assetCheckTimeoutMs: number;
};

export type SileroBridgeResponse = {
  requestId: string;
  result: SileroVadAnalyzeResult;
};
