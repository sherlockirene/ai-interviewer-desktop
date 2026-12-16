// 中文：在正式单题复盘布局上对照主题表面配色，不重排内容或图例。
import type { CSSProperties } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { CandidateCardReviewInsight } from '../CandidateCardReviewInsight';
import {
  SCORE_PALETTE_PROTOTYPE_VARIANTS,
  type ScorePalettePrototypeVariant,
} from './scorePalettePrototypeTheme';
import {
  buildCandidateCardDisplayModel,
  candidateCardReviewFixtures,
} from './singleCardReadyFixtures';

/** 中文：保留原始复盘样本分值，便于与用户截图逐项对照。 */
const ORIGINAL_DIMENSION_SCORES = {
  relevance: 75,
  reliability: 70,
  coverage: 70,
  substantiation: 65,
  clarity: 80,
} as const;

/** 中文：原型只调整主题表面，分值、图例与图表业务颜色沿用正式组件。 */
export interface ScorePalettePrototypeProps {
  /** 中文：Storybook 当前展示的明暗模式。 */
  mode: 'light' | 'dark';
  /** 中文：只切换背景表面，不改变复盘图表内容与语义颜色。 */
  palette?: ScorePalettePrototypeVariant;
  /** 中文：展示维度暂缺时，校验原图例仍保留缺失语义。 */
  missingDimension?: boolean;
}

const ACTION_CLASS =
  'rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)]';

/** 中文：复制正式 fixture 后只覆写视觉样例分值，不改共享业务数据。 */
const createReviewFixture = (
  /** 中文：是否生成清晰度暂缺的验证样本。 */ missingDimension: boolean
) => {
  const fixture = structuredClone(candidateCardReviewFixtures.medium);
  fixture.output.dimensions.relevance.score =
    ORIGINAL_DIMENSION_SCORES.relevance;
  fixture.output.dimensions.reliability.score =
    ORIGINAL_DIMENSION_SCORES.reliability;
  fixture.output.dimensions.coverage.score = ORIGINAL_DIMENSION_SCORES.coverage;
  fixture.output.dimensions.substantiation.score =
    ORIGINAL_DIMENSION_SCORES.substantiation;
  fixture.output.dimensions.clarity.score = ORIGINAL_DIMENSION_SCORES.clarity;
  fixture.derived = { scoreBand: '部分命中', totalScore: 71 };
  if (missingDimension) {
    (
      fixture.output.dimensions as Partial<typeof fixture.output.dimensions>
    ).clarity = undefined;
  }
  return fixture;
};

/** 中文：使用正式单题复盘组件，完整保留图表、信息岛与彩色图例。 */
export const ScorePalettePrototype = ({
  mode,
  palette = 'coolMist',
  missingDimension = false,
}: ScorePalettePrototypeProps) => {
  const surfaces = SCORE_PALETTE_PROTOTYPE_VARIANTS[palette][mode];
  const fixture = createReviewFixture(missingDimension);
  const canvasStyle = {
    '--ui-surface-base': surfaces.base,
    '--ui-surface-card': surfaces.card,
    '--ui-surface-raised': surfaces.raised,
    '--ui-border': surfaces.border,
    '--ui-chart-grid': surfaces.chartGrid,
    '--ui-chart-wash': surfaces.chartWash,
    '--ui-selected-surface': surfaces.selectedSurface,
    '--ui-selected-border': surfaces.selectedBorder,
    backgroundColor: surfaces.canvas,
  } as CSSProperties;

  return (
    <ThemeScope preferences={{ accent: 'blue', mode }} className="min-h-screen">
      <div
        className="min-h-screen px-3 py-3 text-[var(--ui-text-primary)] sm:px-5 sm:py-5"
        data-score-palette-canvas
        data-score-palette-mode={mode}
        data-score-palette-variant={palette}
        style={canvasStyle}
      >
        <main
          className="mx-auto w-full max-w-[1600px]"
          data-score-palette-prototype={mode}
        >
          <CandidateCardReviewInsight
            cardContext={{
              order: 5,
              questionTitle:
                '如果核心推荐接口要从单机房演进到多机房容灾，你会如何制定迁移方案？',
            }}
            derived={
              missingDimension
                ? { scoreBand: fixture.derived.scoreBand }
                : fixture.derived
            }
            displayModel={buildCandidateCardDisplayModel(
              candidateCardReviewFixtures.medium
            )}
            headerAction={
              <button className={ACTION_CLASS} type="button">
                重新生成复盘
              </button>
            }
            incompleteState={
              missingDimension
                ? { completeness: 72, kind: 'scoring' }
                : undefined
            }
            review={fixture.output}
            status={missingDimension ? 'partial' : 'ready'}
            title="单题复盘"
          />
        </main>
      </div>
    </ThemeScope>
  );
};
