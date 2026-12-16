import { RefreshCw } from 'lucide-react';
// 中文：并列展示单卡与整轮复盘的大卡分区，不接入生产页面。
import type { CSSProperties } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import { CandidateCardReviewInsight } from '../CandidateCardReviewInsight';
import { CandidateSessionReviewInsight } from '../CandidateSessionReviewInsight';
import {
  SCORE_PALETTE_PROTOTYPE_VARIANTS,
  SCORE_REVIEW_AREA_CHART_GRID,
  SCORE_REVIEW_AREA_PALETTES,
  SCORE_REVIEW_AREA_SURFACES,
  type ScorePalettePrototypeVariant,
} from './scorePalettePrototypeTheme';
import {
  buildCandidateCardDisplayModel,
  candidateCardReviewFixtures,
} from './singleCardReadyFixtures';
import { EMPTY_CARD_DISPLAY_MODEL } from './singleCardStateFixtures';
import './ReviewPaletteSectionsPrototype.css';

/** 中文：Storybook 对照页仅切换浅色或深色外观。 */
export interface ReviewPaletteSectionsPrototypeProps {
  /** 中文：当前预览的主题明暗模式。 */
  mode: 'light' | 'dark';
}

/** 中文：复盘页面中两个互斥的大范围分区标识。 */
type ReviewPaletteArea = 'singleCard' | 'fullSession';

/** 中文：React 样式类型补充 CSS 主题变量键，供 Story 的局部主题预览使用。 */
type CSSPropertiesWithThemeVariables = CSSProperties & {
  [property: `--${string}`]: string | number | undefined;
};

/** 中文：将选择的表面角色注入单个复盘分区，并保留主题语义色。 */
const createAreaStyle = (
  /** 中文：当前分区使用的表面配色标识。 */
  palette: ScorePalettePrototypeVariant,
  /** 中文：当前复盘大卡对应的分区角色。 */
  area: ReviewPaletteArea,
  /** 中文：当前分区的浅色或深色角色集合。 */
  mode: 'light' | 'dark'
): CSSPropertiesWithThemeVariables => {
  const surfaces = SCORE_PALETTE_PROTOTYPE_VARIANTS[palette][mode];
  const areaSurface = SCORE_REVIEW_AREA_SURFACES[mode][area];
  const diagnosisSurface =
    'diagnosisSurface' in areaSurface
      ? {
          '--ui-review-diagnosis-surface': areaSurface.diagnosisSurface,
          '--ui-review-diagnosis-border': areaSurface.diagnosisBorder,
          '--ui-review-diagnosis-action-surface': 'transparent',
          '--ui-review-diagnosis-action-border': 'transparent',
        }
      : {};
  return {
    '--ui-surface-base': surfaces.base,
    '--ui-surface-card': surfaces.card,
    '--ui-surface-raised': surfaces.raised,
    '--ui-border': surfaces.border,
    '--ui-chart-grid': SCORE_REVIEW_AREA_CHART_GRID[mode][area],
    '--ui-chart-wash': surfaces.chartWash,
    '--ui-review-chart-surface': surfaces.raised,
    '--ui-review-chart-border': surfaces.border,
    '--ui-review-area-surface': areaSurface.background,
    '--ui-selected-surface': surfaces.selectedSurface,
    '--ui-selected-border': surfaces.selectedBorder,
    ...diagnosisSurface,
    backgroundColor: areaSurface.background,
    borderColor: areaSurface.border,
  };
};

/** 中文：用两张一级容器区分复盘范围，容器内压平重复图表卡片层级。 */
export const ReviewPaletteSectionsPrototype = ({
  mode,
}: ReviewPaletteSectionsPrototypeProps) => {
  const areaPalettes = SCORE_REVIEW_AREA_PALETTES[mode];
  const canvas = SCORE_PALETTE_PROTOTYPE_VARIANTS.pearlGraphite[mode];
  const singleFixture = candidateCardReviewFixtures.medium;

  return (
    <ThemeScope preferences={{ accent: 'blue', mode }} className="min-h-screen">
      <div
        className="score-palette-comparison h-screen min-h-screen overflow-x-hidden overflow-y-auto px-3 py-4 text-[var(--ui-text-primary)] sm:px-5 sm:py-6 lg:px-8"
        data-review-palette-comparison={mode}
        style={{ backgroundColor: canvas.canvas }}
      >
        <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
          <section
            className="review-palette-area min-w-0 overflow-clip rounded-[18px] border p-4 sm:p-5 lg:p-6"
            data-review-palette-area="single-card"
            data-review-chart-boundary="subtle"
            data-review-chart-layout="airy-radar"
            data-review-palette-name={areaPalettes.singleCard}
            style={createAreaStyle(areaPalettes.singleCard, 'singleCard', mode)}
          >
            <CandidateCardReviewInsight
              cardContext={{
                order: 5,
                questionTitle:
                  '如果核心推荐接口要从单机房演进到多机房容灾，你会如何制定迁移方案？',
              }}
              derived={singleFixture.derived}
              displayModel={buildCandidateCardDisplayModel(singleFixture)}
              headerAction={
                <button
                  aria-label="重新生成复盘"
                  className="review-palette-action review-palette-action--primary"
                  data-review-palette-action="single-card"
                  type="button"
                >
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>重新生成复盘</span>
                </button>
              }
              review={singleFixture.output}
              status="ready"
              title="单卡复盘"
            />
          </section>

          <section
            className="review-palette-area min-w-0 overflow-clip rounded-[18px] border p-4 sm:p-5 lg:p-6"
            data-review-palette-area="full-session"
            data-review-chart-boundary="subtle"
            data-review-chart-layout="inline-chart-captions"
            data-review-palette-name={areaPalettes.fullSession}
            style={createAreaStyle(
              areaPalettes.fullSession,
              'fullSession',
              mode
            )}
          >
            <CandidateSessionReviewInsight
              displayModel={EMPTY_CARD_DISPLAY_MODEL}
              headerAction={
                <button
                  aria-label="重新生成整轮"
                  className="review-palette-action review-palette-action--primary"
                  data-review-palette-action="full-session"
                  type="button"
                >
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>重新生成整轮</span>
                </button>
              }
              review={candidateSessionReviewReadyFixture}
              status="ready"
              title="整轮复盘"
            />
          </section>
        </main>
      </div>
    </ThemeScope>
  );
};
