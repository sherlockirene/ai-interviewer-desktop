// 复习工作区非正常态使用的生产形状计划库数据。
import type { ReviewPlanLibraryDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { buildReviewPlanLibrarySelection } from '../../../model/reviewPlanLibrarySelection';
import {
  reviewPlanWorkspaceReadyCatalog,
  reviewPlanWorkspaceReadyFixture,
} from './reviewPlanWorkspaceReadyFixture';

const emptySelection = buildReviewPlanLibrarySelection({
  matchingPlans: [],
  selectedPlanIds: [],
});

/** 首次进入复习工作区且还没有任何计划。 */
export const reviewWorkspaceNoPlansFixture: ReviewPlanLibraryDisplayModel = {
  ...reviewPlanWorkspaceReadyFixture,
  selectedPlanId: undefined,
  groups: [],
  selection: emptySelection,
};

/** 搜索词没有命中计划，当前已打开计划仍可在主区阅读。 */
export const reviewWorkspaceSearchEmptyFixture: ReviewPlanLibraryDisplayModel =
  {
    ...reviewPlanWorkspaceReadyFixture,
    searchQuery: '移动端架构',
    groups: [],
    selection: emptySelection,
    searchResultLabel: '没有匹配当前关键词的计划',
  };

/** 进行中分组进入完整分页视图，其他分组保持可见。 */
export const reviewWorkspaceSingleGroupExpandedFixture: ReviewPlanLibraryDisplayModel =
  {
    ...reviewPlanWorkspaceReadyFixture,
    groups: reviewPlanWorkspaceReadyFixture.groups.map(group => ({
      ...group,
      expanded: group.id === 'active',
    })),
  };

const crossCategorySelection = buildReviewPlanLibrarySelection({
  matchingPlans: reviewPlanWorkspaceReadyCatalog,
  selectedPlanIds: ['plan-backend', 'plan-spring'],
});

/** 跨分类批量选择，只允许进入永久删除确认。 */
export const reviewWorkspaceBulkSelectionFixture: ReviewPlanLibraryDisplayModel =
  {
    ...reviewPlanWorkspaceReadyFixture,
    bulkMode: true,
    selection: crossCategorySelection,
  };

/** 计划生成失败仍留在进行中分组，并保留删除与重新生成入口。 */
export const reviewWorkspaceGenerationFailedFixture: ReviewPlanLibraryDisplayModel =
  {
    ...reviewPlanWorkspaceReadyFixture,
    groups: reviewPlanWorkspaceReadyFixture.groups.map(group =>
      group.id === 'active'
        ? {
            ...group,
            items: group.items.map((item, index) =>
              index === 0
                ? {
                    ...item,
                    status: 'generation_failed',
                    statusLabel: '生成失败',
                    progressLabel: '结构校验失败 · 可重新生成',
                  }
                : item
            ),
          }
        : group
    ),
  };
