// 中文：交叉检查生产入口、场景和精确缺口，避免新增页面被验收遗漏。
import { matchRoutes } from 'react-router-dom';
import type { AcceptanceCoverageGap } from '../src/renderer/dev/storybook/acceptanceEntryTypes';
import type { ProductionAcceptanceEntries } from './acceptanceProductionEntries';

/** 中文：覆盖检查只读取场景入口，不消费业务夹具。 */
export interface AcceptanceEntryScene {
  /** 中文：具体场景的正式路径。 */ route: string;
  /** 中文：正式操作类型及可选设置分类。 */
  preparation: { kind: string; section?: string };
}

export function checkAcceptanceEntryCoverage(
  /** 中文：生产代码自动提取的入口。 */ production: ProductionAcceptanceEntries,
  /** 中文：能力矩阵中的实际场景。 */ scenes: readonly AcceptanceEntryScene[],
  /** 中文：能力矩阵声明的精确入口缺口。 */ gaps: readonly AcceptanceCoverageGap[]
): string[] {
  const issues: string[] = [];
  // 中文：与正式页面共用路由匹配规则，保留优先级、可选参数与末尾斜线语义。
  const routeDefinitions = production.routes.map(path => ({ path }));
  const coveredRoutes = new Set<string>();
  const coveredSections = new Set<string>();
  for (const scene of scenes) {
    const route = matchRoutes(routeDefinitions, scene.route)?.at(-1)?.route
      .path;
    if (!route) issues.push(`验收场景引用不存在的生产路由：${scene.route}`);
    else coveredRoutes.add(route);
    if (scene.preparation.kind === 'settings') {
      const section = scene.preparation.section ?? '';
      if (!production.settingsSections.includes(section))
        issues.push(`验收场景引用不存在的设置分类：${section}`);
      else coveredSections.add(section);
    }
  }
  const routeGaps = new Set<string>();
  const sectionGaps = new Set<string>();
  for (const gap of gaps) {
    if (!gap.reason.trim())
      issues.push(`验收缺口必须说明原因：${gap.capability}`);
    const entry = gap.entry;
    if (!entry) continue;
    const isRoute = entry.kind === 'route';
    const identity = isRoute ? entry.path : entry.section;
    const existing = isRoute ? production.routes : production.settingsSections;
    const covered = isRoute ? coveredRoutes : coveredSections;
    const pending = isRoute ? routeGaps : sectionGaps;
    if (!existing.includes(identity))
      issues.push(`验收缺口引用不存在的生产入口：${identity}`);
    else if (covered.has(identity))
      issues.push(`生产入口已有场景，必须移除过期入口缺口：${identity}`);
    else if (pending.has(identity))
      issues.push(`生产入口缺口重复登记：${identity}`);
    else if (gap.reason.trim()) pending.add(identity);
  }
  for (const route of production.routes) {
    if (!coveredRoutes.has(route) && !routeGaps.has(route))
      issues.push(`生产路由未登记验收场景或精确缺口：${route}`);
  }
  for (const section of production.settingsSections) {
    if (!coveredSections.has(section) && !sectionGaps.has(section))
      issues.push(`设置分类未登记验收场景或精确缺口：${section}`);
  }
  return issues;
}
