/**
 * 视频工厂的稳定入口。状态实现暂与已定稿的 Journey v1 原型同源；调用方不得
 * 再直接依赖普通 Storybook 目录，后续迁移实现时此公共合同保持不变。
 */
export {
  JOURNEY_PHASES,
  buildJourneyViewState,
  buildPhaseState as buildJourneyVideoState,
} from './usePrototypeJourney';

export type {
  AiFieldRun,
  JourneyActions,
  JourneyPhase,
  JourneyState,
} from './usePrototypeJourney';
