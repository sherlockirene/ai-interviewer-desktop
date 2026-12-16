// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';

const { prepareInterviewScene } = vi.hoisted(() => ({
  prepareInterviewScene: vi.fn(async () => undefined),
}));

vi.mock('../prepareInterviewScene', () => ({ prepareInterviewScene }));
vi.mock('../acceptanceStoryFactory', () => ({
  acceptanceGlobals: (globals: Record<string, unknown>) => ({
    language: globals.appLanguage === 'en' ? 'en' : 'zh-CN',
  }),
}));

import { FullApplication } from '../../FullApplicationAcceptance.stories';

afterEach(() => prepareInterviewScene.mockClear());

it('Full Application Story 把当前语言传给演示会话准备器', async () => {
  const canvasElement = document.createElement('div');

  await FullApplication.play?.({
    canvasElement,
    globals: { acceptanceScenario: 'normal', darkMode: 'dark', appLanguage: 'en' },
  } as never);

  expect(prepareInterviewScene).toHaveBeenCalledWith(
    canvasElement,
    'normal',
    'dark',
    'en'
  );
});

