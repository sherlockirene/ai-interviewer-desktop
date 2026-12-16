// 中文：同源宣传画布的有限消息边界。
import type { StageRect } from './stageCamera';
import { STAGE_HEIGHT, STAGE_WIDTH } from './stageCanvas';
import type { StageStep } from './stageTimeline';
export type StageMessage = { version: 1; runId: number } & (
  | { type: 'ready' | 'takeover' | 'exit' | 'error' }
  | { type: 'finish' }
  | { type: 'finished' }
  | { type: 'navigate'; step: StageStep }
  | { type: 'guide-progress'; step: StageStep; caption: string }
  | { type: 'target-ready'; step: StageStep; rect: StageRect }
);
/** 拒绝非当前画布、未知动作和额外载荷；矩形基于 1600×1000 桌面画布。 */
export function isStageMessage(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  origin: string,
  source: MessageEventSource | null
): boolean {
  if (!source || event.origin !== origin || event.source !== source)
    return false;
  const value = event.data;
  if (
    !value ||
    typeof value !== 'object' ||
    value.version !== 1 ||
    !Number.isSafeInteger(value.runId) ||
    value.runId < 0
  )
    return false;
  let keys = ['version', 'runId', 'type'];
  if (
    value.type === 'navigate' ||
    value.type === 'guide-progress' ||
    value.type === 'target-ready'
  ) {
    if (!['overview', 'evidence', 'practice'].includes(value.step))
      return false;
    keys = [...keys, 'step'];
    if (value.type === 'guide-progress') {
      keys.push('caption');
      if (
        typeof value.caption !== 'string' ||
        value.caption.trim().length === 0 ||
        value.caption.length > 80
      )
        return false;
    }
    if (value.type === 'target-ready') {
      keys.push('rect');
      const r = value.rect;
      if (
        !r ||
        Object.keys(r).sort().join() !== 'height,width,x,y' ||
        ![r.x, r.y, r.width, r.height].every(Number.isFinite) ||
        r.x < 0 ||
        r.y < 0 ||
        r.width <= 0 ||
        r.height <= 0 ||
        r.x + r.width > STAGE_WIDTH + 1 ||
        r.y + r.height > STAGE_HEIGHT + 1
      )
        return false;
    }
  } else if (
    !['ready', 'takeover', 'exit', 'error', 'finish', 'finished'].includes(
      value.type
    )
  )
    return false;
  return Object.keys(value).every(key => keys.includes(key));
}
