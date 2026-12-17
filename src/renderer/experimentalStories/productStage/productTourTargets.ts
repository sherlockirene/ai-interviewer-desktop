// 中文：集中维护官网导览所依赖的正式界面语义标记。
export const PRODUCT_TOUR_TARGETS = {
  emptyInterview: '[data-product-tour="empty-interview"]',
  sessionList: '[data-product-tour="session-list"]',
  sampleSession:
    '[data-product-tour="session-row"][data-session-id="demo-platform-b-backend-001"] button',
  quickControls: '[data-product-tour="quick-controls"]',
  quickControlsToggle: '[data-product-tour="quick-controls-toggle"]',
  reviewPlanEntry: '[data-product-tour="review-plan-entry"]',
  dismissReviewReminder: '[data-product-tour="dismiss-review-reminder"]',
  returnToInterview: '[data-product-tour="return-to-interview"]',
  singleCardReview: '[data-product-tour="single-card-review"]',
  sessionReview: '[data-product-tour="session-review"]',
  todaySchedule: '[data-product-tour="today-schedule"]',
} as const;
