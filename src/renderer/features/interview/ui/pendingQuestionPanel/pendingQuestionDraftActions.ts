// Action dispatcher for pending question STT draft actions.
import type { SttAction } from './usePendingQuestionDraft';

type PendingQuestionDraftActionDeps = {
  onOverwrite: () => void;
  onMerge: () => void;
  onUndo: () => void;
  onIgnore: () => void;
};

export const applyPendingQuestionDraftAction = (
  action: SttAction,
  deps: PendingQuestionDraftActionDeps
) => {
  if (action === 'overwrite') {
    deps.onOverwrite();
    return;
  }
  if (action === 'merge') {
    deps.onMerge();
    return;
  }
  if (action === 'undo') {
    deps.onUndo();
    return;
  }
  deps.onIgnore();
};