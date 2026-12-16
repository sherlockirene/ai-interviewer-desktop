// 选择创建新计划或加入已有计划的纯展示对话框。
import { createI18nTextProxy } from 'i18n/proxyText';
import { Check, FolderInput, Plus, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  calculateReviewPlanRecommendationSchedule,
  recommendReviewPlanDurationDays,
} from 'renderer/application/domain/reviewPlan/ReviewPlanRecommendationSchedule';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import type { ReviewPlanCreationDraft } from 'shared/review-plan/types';
import type {
  ExistingReviewPlanDisplayModel,
  ReviewDirectionDisplayModel,
} from '../../model/reviewPlanDisplayModels';
import { PlanCardSelection } from './PlanCardSelection';
import { PlanTrainingSettings } from './PlanTrainingSettings';

/** 用户确认的方向去向。 */
export type PlanDestinationSelection =
  | { kind: 'new_plan' }
  | { kind: 'existing_plan'; planId: string };

/** 方向去向对话框参数。 */
export interface PlanDestinationDialogProps {
  /** 对话框是否打开。 */
  isOpen: boolean;
  /** 用户刚刚选择的复习方向。 */
  direction: ReviewDirectionDisplayModel;
  /** 用户确认前的完整创建草稿；候选卡片只来自本轮有效复盘。 */
  draft?: ReviewPlanCreationDraft;
  /** 可加入的已有计划。 */
  existingPlans: ExistingReviewPlanDisplayModel[];
  /** 用户取消本次选择。 */
  onClose: () => void;
  /** 用户确认创建或加入去向。 */
  onConfirm: (selection: PlanDestinationSelection) => void;
  /** 用户增加或移除本轮候选卡片。 */
  onCardSelectionChange?: (cardId: string, selected: boolean) => void;
  /** 用户更新确认周期或训练强度。 */
  onUserOverridesChange?: (
    userOverrides: ReviewPlanCreationDraft['userOverrides']
  ) => void;
  /** 对话框正常或已有计划版本冲突状态。 */
  status?: 'ready' | 'version_conflict';
  /** 版本冲突的用户可读说明。 */
  statusMessage?: string;
  /** Story 或恢复流程预设的初始去向。 */
  initialSelection?: PlanDestinationSelection;
  /** 版本冲突后刷新已有计划和版本。 */
  onRefreshPlans?: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.destinationDialog', {
  ariaLabel: '选择复习方向去向',
  cancel: '取消',
  closeLabel: '关闭方向去向选择',
  confirm: '确认并继续',
  createDescription: '单独生成完整训练计划，之后仍可调整目标和强度。',
  createTitle: '创建新计划',
  directionLabel: '已选择方向',
  existingDescription: '把这个方向作为候选调整加入正在维护的计划。',
  existingTitle: '加入已有计划',
  majorChangeNotice: '加入后先生成计划调整方案，重大变更仍会再次征求确认。',
  noMutationNotice: '确认前不会创建或修改任何计划。',
  refreshPlans: '刷新计划列表',
  recommended: '推荐',
  title: '这个方向要放到哪里？',
  versionConflict: '该计划已有新版本，为避免覆盖当前内容，请刷新后重新确认。',
});

const choiceClass = (selected: boolean) =>
  [
    'flex w-full cursor-pointer items-start gap-3 rounded-md border p-3 text-left transition-colors',
    'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-action)]',
    selected
      ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)]'
      : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] hover:bg-[var(--ui-neutral-hover)]',
  ].join(' ');

/** 展示方向去向选择，不直接创建计划。 */
export const PlanDestinationDialog = (
  /** 对话框展示数据与交互回调。 */ {
    isOpen,
    direction,
    draft,
    existingPlans,
    onClose,
    onConfirm,
    onCardSelectionChange,
    onUserOverridesChange,
    status = 'ready',
    statusMessage,
    initialSelection,
    onRefreshPlans,
  }: PlanDestinationDialogProps
) => {
  const initialDestination = initialSelection?.kind ?? 'new_plan';
  const initialPlanId =
    initialSelection?.kind === 'existing_plan'
      ? initialSelection.planId
      : (existingPlans[0]?.id ?? '');
  const [destination, setDestination] = useState<'new_plan' | 'existing_plan'>(
    initialDestination
  );
  const [selectedPlanId, setSelectedPlanId] = useState(initialPlanId);
  const defaultPlanId = existingPlans[0]?.id ?? '';
  const hasVersionConflict = status === 'version_conflict';
  const hasSelectedCards = !draft || draft.selectedCardIds.length > 0;
  const recommendedDurationDays = draft
    ? recommendReviewPlanDurationDays(draft.selectedCardIds.length)
    : undefined;
  const recommendedDailyMinutes = draft
    ? calculateReviewPlanRecommendationSchedule({
        startAt: 0,
        durationDays:
          draft.userOverrides.durationDays ?? recommendedDurationDays ?? 7,
        cardIds: draft.selectedCardIds,
      }).dailyMinutes
    : undefined;

  useEffect(() => {
    if (!isOpen) return;
    setDestination(initialDestination);
    setSelectedPlanId(initialPlanId || defaultPlanId);
  }, [defaultPlanId, direction.id, initialDestination, initialPlanId, isOpen]);

  const handleConfirm = () => {
    if (destination === 'new_plan') {
      onConfirm({ kind: 'new_plan' });
      return;
    }
    if (selectedPlanId) {
      onConfirm({ kind: 'existing_plan', planId: selectedPlanId });
    }
  };

  return (
    <Modal
      appearance="native-utility"
      ariaLabel={TEXT.ariaLabel}
      closeLabel={TEXT.closeLabel}
      isOpen={isOpen}
      mountScope="window"
      onClose={onClose}
      title={TEXT.title}
    >
      <div className="space-y-4" data-plan-destination-dialog>
        <div className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3">
          <p className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
            {TEXT.directionLabel}
          </p>
          <p className="mt-1 text-sm font-semibold text-[var(--ui-text-primary)]">
            {direction.title}
          </p>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
            {direction.expectedOutcome}
          </p>
        </div>

        {draft ? (
          <PlanCardSelection
            draft={draft}
            onCardSelectionChange={onCardSelectionChange}
          />
        ) : null}

        {draft ? (
          <PlanTrainingSettings
            onChange={onUserOverridesChange}
            recommendedDurationDays={
              hasSelectedCards ? recommendedDurationDays : undefined
            }
            recommendedDailyMinutes={
              hasSelectedCards ? recommendedDailyMinutes : undefined
            }
            userOverrides={draft.userOverrides}
          />
        ) : null}

        {hasVersionConflict ? (
          <div
            className="flex items-start justify-between gap-3 rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2.5"
            data-plan-destination-conflict
          >
            <p className="text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-warning)]">
              {statusMessage ?? TEXT.versionConflict}
            </p>
            {onRefreshPlans ? (
              <button
                className="shrink-0 rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-warning)] transition-colors hover:bg-[var(--ui-status-warning-surface)]"
                data-refresh-existing-plans
                onClick={onRefreshPlans}
                type="button"
              >
                {TEXT.refreshPlans}
              </button>
            ) : null}
          </div>
        ) : null}

        <div
          aria-label={TEXT.ariaLabel}
          className="space-y-2"
          role="radiogroup"
        >
          <label className={choiceClass(destination === 'new_plan')}>
            <input
              checked={destination === 'new_plan'}
              className="sr-only"
              data-plan-destination="new_plan"
              disabled={hasVersionConflict}
              name="plan-destination"
              onChange={() => setDestination('new_plan')}
              type="radio"
            />
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-status-info)]">
              <Plus aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-xs font-medium text-[var(--ui-text-primary)]">
                {TEXT.createTitle}
                <span className="rounded border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] px-1.5 py-0.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-info)]">
                  {TEXT.recommended}
                </span>
              </span>
              <span className="mt-1 block text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]">
                {TEXT.createDescription}
              </span>
            </span>
            {destination === 'new_plan' ? (
              <Check
                aria-hidden="true"
                className="mt-1 h-3.5 w-3.5 text-[var(--ui-status-info)]"
              />
            ) : null}
          </label>

          <label className={choiceClass(destination === 'existing_plan')}>
            <input
              checked={destination === 'existing_plan'}
              className="sr-only"
              data-plan-destination="existing_plan"
              disabled={hasVersionConflict}
              name="plan-destination"
              onChange={() => setDestination('existing_plan')}
              type="radio"
            />
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)]">
              <FolderInput aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-xs font-medium text-[var(--ui-text-primary)]">
                {TEXT.existingTitle}
              </span>
              <span className="mt-1 block text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]">
                {TEXT.existingDescription}
              </span>
            </span>
            {destination === 'existing_plan' ? (
              <Check
                aria-hidden="true"
                className="mt-1 h-3.5 w-3.5 text-[var(--ui-status-info)]"
              />
            ) : null}
          </label>
        </div>

        {destination === 'existing_plan' ? (
          <div className="space-y-2 pl-2" data-existing-plan-list>
            {existingPlans.map(plan => {
              const selected = selectedPlanId === plan.id;
              return (
                <label className={choiceClass(selected)} key={plan.id}>
                  <input
                    checked={selected}
                    className="sr-only"
                    data-existing-plan={plan.id}
                    disabled={hasVersionConflict}
                    name="existing-plan"
                    onChange={() => setSelectedPlanId(plan.id)}
                    type="radio"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-[var(--ui-text-primary)]">
                      {plan.title}
                    </span>
                    <span className="mt-0.5 block text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
                      {plan.statusLabel}
                    </span>
                  </span>
                  {selected ? (
                    <Check
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
                    />
                  ) : null}
                </label>
              );
            })}
            <p className="flex items-start gap-1.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
              <Sparkles
                aria-hidden="true"
                className="mt-0.5 h-3 w-3 shrink-0"
              />
              {TEXT.majorChangeNotice}
            </p>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-[var(--ui-border)] pt-3">
          <p className="text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.noMutationNotice}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-1.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)]"
              onClick={onClose}
              type="button"
            >
              {TEXT.cancel}
            </button>
            <button
              className="rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-3 py-1.5 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-action)] transition-colors hover:bg-[var(--ui-selected-surface)] disabled:cursor-not-allowed disabled:opacity-40"
              data-confirm-plan-destination
              disabled={
                hasVersionConflict ||
                !hasSelectedCards ||
                (destination === 'existing_plan' && !selectedPlanId)
              }
              onClick={handleConfirm}
              type="button"
            >
              {TEXT.confirm}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
