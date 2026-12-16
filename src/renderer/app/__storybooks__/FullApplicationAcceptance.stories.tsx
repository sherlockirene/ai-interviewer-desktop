// 中文：保留正式应用自由浏览入口与原稳定地址，所有能力场景共享生产宿主。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { resolveFullApplicationAcceptanceScenario } from 'renderer/dev/storybook/fullApplicationAcceptanceScenarios';
import { AcceptanceHarness } from './acceptance/AcceptanceHarness';
import { acceptanceGlobals } from './acceptance/acceptanceStoryFactory';
import { prepareInterviewScene } from './acceptance/prepareInterviewScene';

const meta = {
  id: 'application-full-acceptance',
  title: '产品视觉验收/完整应用/自由浏览',
  parameters: {
    layout: 'fullscreen',
    controls: { disable: true },
    productionThemeSync: true,
    docs: { story: { inline: false, autoplay: true, height: '800px' } },
  },
  render: (_args, context) => {
    const scenario = resolveFullApplicationAcceptanceScenario(
      context.globals.acceptanceScenario
    );
    const globals = acceptanceGlobals(context.globals);
    return (
      <AcceptanceHarness
        key={`${scenario}:${globals.language}`}
        scenario={scenario}
        mode={globals.mode}
        accent={globals.accent}
        fontScale={globals.fontScale}
        language={globals.language}
      />
    );
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：历史异常链接仍可读取 globals；新能力场景从左侧直接进入。 */
export const FullApplication: Story = {
  name: '完整应用／自由浏览',
  play: async ({ canvasElement, globals }) =>
    prepareInterviewScene(
      canvasElement,
      resolveFullApplicationAcceptanceScenario(globals.acceptanceScenario),
      globals.darkMode === 'light' ? 'light' : 'dark',
      acceptanceGlobals(globals).language
    ),
};
