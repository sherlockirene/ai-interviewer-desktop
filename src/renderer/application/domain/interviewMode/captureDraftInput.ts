// Capture draft builders for realtime remote STT text.

import {
  resolveAudioSemanticRole,
  resolveRemoteCaptureDraftKind,
} from './interviewModeRouting';
import type { CaptureDraft, InterviewMode } from './interviewModeTypes';

type BuildRemoteCaptureDraftInput = {
  /** 提交时采用的面试模式；决定草稿业务语义。 */
  mode: InterviewMode;
  /** remote STT 或用户编辑后的待提交文本。 */
  text: string;
  /** 文本来源；用户编辑后必须覆盖原始 STT 来源。 */
  source?: CaptureDraft['source'];
  /** 测试注入时间；用于稳定草稿时间戳。 */
  now?: number;
  /** 测试注入 ID 生成器；用于稳定草稿 ID。 */
  createId?: () => string;
};

const defaultCreateId = (): string => `draft_${Date.now()}`;

export const buildRemoteCaptureDraft = (
  input: BuildRemoteCaptureDraftInput
): CaptureDraft | undefined => {
  const text = input.text.trim();
  if (!text) {
    return undefined;
  }
  const timestamp = input.now ?? Date.now();
  return {
    id: (input.createId ?? defaultCreateId)(),
    kind: resolveRemoteCaptureDraftKind(input.mode),
    text,
    source: input.source ?? 'stt',
    audioParty: 'remote',
    semanticRole: resolveAudioSemanticRole(input.mode, 'remote'),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};
