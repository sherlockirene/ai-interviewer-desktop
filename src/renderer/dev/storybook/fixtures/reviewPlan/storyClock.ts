// E02 复习计划宣传片的固定时钟：所有 fixtures 共享同一“现在”，保证任意机器、
// 任意日期编译与断言结果一致。
export const ONE_DAY_MS = 86_400_000;

/** 视频基线固定时间（UTC），供 mapper 的 now 与全部相对时间派生。 */
export const STORY_NOW = Date.UTC(2026, 6, 30, 8, 0, 0);

/** 计划版本创建时间，覆盖一轮四周练习与目标卡的历史记录。 */
export const STORY_PLAN_CREATED_AT = STORY_NOW - 28 * ONE_DAY_MS;
