import { useNavigate } from 'react-router-dom';
// 中文：设置页通过已有公共状态组件展示实时运行状态。
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import {
  getLongTermMemoryReason,
  getLongTermMemoryState,
} from 'renderer/features/interview/hooks/main/mainScreenState.selectors';
import { STATUS_BAR_TEXT } from 'renderer/shared/ui/StatusBar/statusBarMessages';
import { useQdrantHealth } from 'renderer/features/interview/hooks/main/useQdrantHealth';
import { useMemoryRetrievalHealth } from 'renderer/features/interview/hooks/main/useMemoryRetrievalHealth';
import { useMemoryDependencyHealth } from 'renderer/features/interview/hooks/main/useMemoryDependencyHealth';
import { buildStatusModel } from 'renderer/features/interview/model/mainScreenModel';
import { MAIN_SCREEN_TEXT } from 'renderer/features/interview/text/mainScreenText';
import { LocalModelDownloadStatus } from 'renderer/features/localModels/LocalModelDownloadStatus.container';
import { StatusBar } from 'renderer/shared/ui/StatusBar/StatusBar';
import { useStatusShortcutHints } from 'renderer/shared/ui/StatusBar/useStatusShortcutHints';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

/** 中文：视图快照来自现有运行时订阅。 */
export function SettingsStatusBar({
  viewState,
}: { viewState: InterviewViewState }) {
  const shortTerm = useSettingsStore(state => state.shortTermMemoryEnabled);
  const longTerm = useSettingsStore(state => state.longTermMemoryEnabled);
  const health = useQdrantHealth(longTerm);
  const retrievalHealth = useMemoryRetrievalHealth();
  const dependencyHealth = useMemoryDependencyHealth(longTerm);
  const reason = getLongTermMemoryReason(
    health,
    retrievalHealth,
    dependencyHealth
  );
  const navigate = useNavigate();
  const hints = useStatusShortcutHints();
  const model = buildStatusModel({ viewState, text: MAIN_SCREEN_TEXT });
  return (
    <StatusBar
      {...model}
      hints={hints}
      shortTermMemoryEnabled={shortTerm}
      longTermMemoryState={getLongTermMemoryState(
        longTerm,
        health,
        retrievalHealth,
        dependencyHealth
      )}
      longTermMemoryDetail={
        reason ? STATUS_BAR_TEXT.memory.longTerm[reason] : undefined
      }
      afterLongTermMemoryStatus={<LocalModelDownloadStatus />}
      onOpenReviewPlans={() => navigate('/review')}
    />
  );
}
