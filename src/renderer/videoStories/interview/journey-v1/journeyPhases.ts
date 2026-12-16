/** Journey v1 批准状态序列；清单与运行时共享，且不加载 React。 */
export const JOURNEY_PHASES = [
  'home',
  'session',
  'resume',
  'job',
  'details',
  'devices',
  'listening',
  'confirmed',
  'streaming',
  'completed',
  'answered',
  'cardReview',
  'sessionReview',
] as const;

export type JourneyPhase = (typeof JOURNEY_PHASES)[number];
