/**
 * 中文：Interview 页面组件使用的视觉表面变体。
 *
 * `default` 保留现有组件的独立卡片外观；`qa-card` 表示组件属于同一张
 * QA 结果卡，只负责内容和分隔线，不再自行创建嵌套卡片表面。
 */
export type InterviewSurfaceVariant = 'default' | 'qa-card';
