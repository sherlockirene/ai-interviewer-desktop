// 中文：整轮复盘当前维度诊断的紧凑图表卡实验，不导入正式页面。
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  REVIEW_DIMENSION_DEFINITIONS,
  type ReviewDimensionId,
} from 'renderer/application/domain/replay/scoring';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import { SessionDimensionDiagnosisConcepts } from './SessionDimensionDiagnosisConcepts';
import './sessionDimensionDiagnosisConcepts.css';

const meta = {
  title: 'Experimental/Session Review/Current Dimension Diagnosis',
  component: SessionDimensionDiagnosisConcepts,
  args: {
    review: candidateSessionReviewReadyFixture,
    activeDimensionId: 'reliability' as ReviewDimensionId,
  },
  argTypes: {
    activeDimensionId: {
      control: 'select',
      options: REVIEW_DIMENSION_DEFINITIONS.map(item => item.id),
      labels: {
        relevance: '切题度',
        reliability: '可靠性',
        coverage: '完整度',
        substantiation: '说服力',
        clarity: '清晰度',
      },
    },
    review: { table: { disable: true } },
  },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'light' },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'dark' ? 'dark' : 'light',
          accent: 'mint',
        }}
        className="min-h-screen bg-[var(--background)] text-[var(--foreground)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof SessionDimensionDiagnosisConcepts>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：保留原 Story ID，便于当前预览标签热更新到紧凑单卡。 */
export const LayoutComparison: Story = { name: '紧凑图表卡' };
