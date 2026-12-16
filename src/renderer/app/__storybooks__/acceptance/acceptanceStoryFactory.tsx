// 中文：能力 Story 仅绑定矩阵身份，渲染统一正式宿主，不复制页面或样式。
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ACCEPTANCE_SCENES,
  type AcceptanceScene,
  type AcceptanceSceneId,
} from 'renderer/dev/storybook/fullApplicationAcceptanceMatrix';
import { normalizeInterfaceFontScale } from 'renderer/shared/ui/theme/interfaceTypography';
import {
  AcceptanceHarness,
  type AcceptanceHarnessProps,
} from './AcceptanceHarness';
import { prepareAcceptanceScene } from './prepareAcceptanceScene';

/** 中文：场景只暴露身份，业务数据由矩阵定义。 */
interface AcceptanceArgs {
  /** 中文：场景登记身份，不开放任意替换组件。 */
  sceneId: AcceptanceSceneId;
}

/** 中文：工具栏参数经正式设置应用，未知值安全回退。 */
export function acceptanceGlobals(
  /** 中文：Storybook 全局外观条件。 */ globals: Record<string, unknown>
): Pick<AcceptanceHarnessProps, 'mode' | 'accent' | 'fontScale' | 'language'> {
  const requestedLanguage =
    globals.appLanguage === 'en' ||
    (typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('appLanguage') === 'en');
  return {
    language: requestedLanguage ? 'en' : 'zh-CN',
    mode: globals.darkMode === 'light' ? ('light' as const) : ('dark' as const),
    accent:
      globals.accent === 'blue' || globals.accent === 'violet'
        ? globals.accent
        : ('mint' as const),
    fontScale: normalizeInterfaceFontScale(Number(globals.fontScale ?? 100)),
  };
}

/** 中文：CSF 分组只提供显示路径，所有组共用同一渲染入口。 */
export function acceptanceMeta(
  /** 中文：固定的 Storybook 分组身份。 */ id: string,
  /** 中文：能力目录路径。 */ title: string
) {
  return {
    id,
    title,
    parameters: {
      layout: 'fullscreen',
      controls: { disable: true },
      productionThemeSync: true,
      docs: { story: { inline: false, autoplay: true, height: '800px' } },
    },
  } satisfies Meta<AcceptanceArgs>;
}

/** 中文：每个场景到达目标后保持该展示态，恢复操作留给独立测试或用户。 */
export function acceptanceStoryFactory(
  /** 中文：单一能力矩阵中的稳定身份。 */ sceneId: AcceptanceSceneId
): StoryObj<AcceptanceArgs> {
  const scene: AcceptanceScene = ACCEPTANCE_SCENES[sceneId];
  return {
    name: scene.label,
    args: { sceneId },
    render: (_args, context) => {
      const globals = acceptanceGlobals(context.globals);
      return (
        <AcceptanceHarness
          key={`${sceneId}:${globals.language}`}
          route={scene.route}
          scenario={scene.scenario}
          reviewPlanState={scene.reviewPlanState}
          mode={globals.mode}
          accent={globals.accent}
          fontScale={globals.fontScale}
          language={globals.language}
        />
      );
    },
    parameters: { docs: { description: { story: scene.checkpoint } } },
    play: async ({ canvasElement, globals }) => {
      const language = acceptanceGlobals(globals).language;
      await prepareAcceptanceScene(
        canvasElement,
        scene,
        globals.darkMode === 'light' ? 'light' : 'dark',
        language
      );
    },
  };
}
