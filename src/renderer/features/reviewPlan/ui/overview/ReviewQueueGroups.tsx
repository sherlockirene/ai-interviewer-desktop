// 复习总览中正式队列的分组展示。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import type { ReviewQueueItemDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_GROUP_TITLE,
  REVIEW_PLAN_META_TEXT,
} from '../reviewPlanVisualStyles';
import { ReviewQueueCard, type ReviewQueueCardText } from './ReviewQueueCard';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queueGroups', {
  countDescription: '{{count}} · {{description}}',
  empty: '当前没有卡片',
});

/** 正式队列中的一个展示分组。 */
export interface ReviewQueueGroupDisplayModel {
  /** 稳定的分组标识，用于测试和 DOM 定位。 */
  id: string;
  /** 分组标题。 */
  title: string;
  /** 分组含义说明。 */
  description: string;
  /** 分组内已去重、已排序的卡片。 */
  items: ReviewQueueItemDisplayModel[];
}

/** 正式队列分组展示参数。 */
export interface ReviewQueueGroupsProps {
  /** 按现在、提前、后续和完成顺序传入的分组。 */
  groups: ReviewQueueGroupDisplayModel[];
  /** 卡片内部固定文案。 */
  labels: ReviewQueueCardText;
  /** 打开卡片详情，不改变正式队列顺序。 */
  onOpenCard: (cardId: string) => void;
}

/** 只负责渲染正式队列分组，不承担入口按钮或队列计算。 */
export const ReviewQueueGroups = ({
  groups,
  labels,
  onOpenCard,
}: ReviewQueueGroupsProps) => (
  <div className="mt-3 space-y-5">
    {groups.map(group => {
      const columnsClass =
        group.items.length === 1
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : group.items.length === 3
            ? 'grid-cols-1 lg:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2';

      return (
        <section
          className="py-0"
          data-formal-queue-group={group.id}
          key={group.id}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h5 className={REVIEW_PLAN_GROUP_TITLE}>{group.title}</h5>
            <span className={REVIEW_PLAN_META_TEXT}>
              {translateI18nText(
                'reviewPlan',
                'ui.queueGroups.countDescription',
                '{{count}} 张 · {{description}}',
                { count: group.items.length, description: group.description }
              )}
            </span>
          </div>
          <div className={`mt-2 grid gap-x-3 gap-y-3 ${columnsClass}`}>
            {group.items.length === 0 ? (
              <p className="col-span-full py-3 text-center text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                {TEXT.empty}
              </p>
            ) : null}
            {group.items.map((item, index) => (
              <ReviewQueueCard
                index={index}
                item={item}
                key={item.id}
                labels={labels}
                onOpenCard={onOpenCard}
              />
            ))}
          </div>
        </section>
      );
    })}
  </div>
);
