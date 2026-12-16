// 复习计划跨模块共享的基础值类型。

/** 复习内容在当前计划中的业务优先级。 */
export type ReviewPriority = 'high' | 'medium' | 'low';

/** 用户界面中一项结论或指标的真实数据来源。 */
export type ReviewDataSource = 'ai' | 'aggregate' | 'scheduler' | 'user';
