import { DEMO_REVIEW_BLUEPRINTS } from '../reviewDemoBlueprints';
import { materializeDemoReviewSession } from '../reviewDemoBuilder';
import type { DemoSession } from '../types';
import { bytedanceFe } from './bytedance-fe';
import { platformBBackend } from './platform-b-backend';
import { xiaohongshuPm } from './xiaohongshu-pm';

export const DEMO_SESSIONS: DemoSession[] = [
  bytedanceFe,
  xiaohongshuPm,
  platformBBackend,
];

/**
 * 构建当前版本的完整示例会话。
 * @param now 本批示例复盘与评分统一使用的生成时间。
 * @param sourceSessions 待物化的示例来源；默认使用正式内置示例。
 */
export const buildDemoSessions = async (
  now: number,
  sourceSessions: DemoSession[] = DEMO_SESSIONS
): Promise<DemoSession[]> => {
  const blueprintBySessionId = new Map(
    DEMO_REVIEW_BLUEPRINTS.map(blueprint => [blueprint.sessionId, blueprint])
  );
  const sessions: DemoSession[] = [];
  for (const demo of sourceSessions) {
    const blueprint = blueprintBySessionId.get(demo.session.id);
    sessions.push(
      blueprint
        ? await materializeDemoReviewSession(demo, blueprint, now)
        : demo
    );
  }
  return sessions;
};
