// 计划创建弹框内可由用户调整的周期和训练强度设置。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import type { ReviewPlanCreationDraft } from 'shared/review-plan/types';
import { REVIEW_PLAN_SUPPORT_SURFACE } from '../reviewPlanVisualStyles';

type ReviewPlanUserOverrides = ReviewPlanCreationDraft['userOverrides'];

/** 训练设置参数。 */
export interface PlanTrainingSettingsProps {
  /** 当前草稿中的用户调整值。 */
  userOverrides: ReviewPlanUserOverrides;
  /** 程序按卡片数量给出的默认周期。 */
  recommendedDurationDays?: number;
  /** 程序根据卡片规模和阶段窗口派生的每日建议分钟数。 */
  recommendedDailyMinutes?: number;
  /** 用户更新周期或训练强度。 */
  onChange?: (userOverrides: ReviewPlanUserOverrides) => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.trainingSettings', {
  derivedDailyMinutesPending: '每日建议将根据卡片数量计算',
  durationDays: '持续天数',
  intensity: '训练强度',
  intensive: '高强度',
  light: '轻量',
  standard: '标准',
  title: '训练设置',
});

const derivedDailyMinutes = (minutes: number) =>
  translateI18nText(
    'reviewPlan',
    'ui.legacy.trainingSettings.derivedDailyMinutes',
    '每日建议约 {{minutes}} 分钟',
    { minutes }
  );

/** 与生成服务保持一致的创建计划默认周期。 */
const DEFAULT_DURATION_DAYS = 7;

const parsePositiveNumber = (
  /** 数字输入框的原始文本。 */ value: string
): number | undefined => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
};

/** 展示创建计划默认设置；每日投入由程序派生。 */
export const PlanTrainingSettings = ({
  userOverrides,
  recommendedDurationDays,
  recommendedDailyMinutes,
  onChange,
}: PlanTrainingSettingsProps) => (
  <section
    className={`space-y-2 ${REVIEW_PLAN_SUPPORT_SURFACE} p-3`}
    data-plan-training-settings
  >
    <h3 className="text-xs font-medium text-[var(--ui-text-primary)]">
      {TEXT.title}
    </h3>
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1">
        <span className="block text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {TEXT.durationDays}
        </span>
        <input
          className="w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2 py-1.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)] outline-none focus:border-[var(--ui-status-info-border)]"
          min={1}
          data-plan-duration-input
          onChange={event =>
            onChange?.({
              ...userOverrides,
              durationDays: parsePositiveNumber(event.target.value),
            })
          }
          type="number"
          value={
            userOverrides.durationDays ??
            recommendedDurationDays ??
            DEFAULT_DURATION_DAYS
          }
        />
      </label>
      <label className="space-y-1">
        <span className="block text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {TEXT.intensity}
        </span>
        <select
          className="w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2 py-1.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)] outline-none focus:border-[var(--ui-status-info-border)]"
          data-plan-intensity-input
          onChange={event =>
            onChange?.({
              ...userOverrides,
              intensity: event.target
                .value as ReviewPlanUserOverrides['intensity'],
            })
          }
          value={userOverrides.intensity ?? 'standard'}
        >
          <option value="light">{TEXT.light}</option>
          <option value="standard">{TEXT.standard}</option>
          <option value="intensive">{TEXT.intensive}</option>
        </select>
      </label>
    </div>
    <p
      className="text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]"
      data-plan-derived-daily-minutes
    >
      {typeof recommendedDailyMinutes === 'number'
        ? derivedDailyMinutes(recommendedDailyMinutes)
        : TEXT.derivedDailyMinutesPending}
    </p>
  </section>
);
