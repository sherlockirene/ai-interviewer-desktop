// 中文：生产验收入口和共享宿主的精确允许清单，不按目录整体放行。
export const ACCEPTANCE_STORY_ENTRIES = [
  'src/renderer/app/__storybooks__/FullApplicationAcceptance.stories.tsx',
  'src/renderer/app/__storybooks__/acceptance/SettingsAcceptance.stories.tsx',
  'src/renderer/app/__storybooks__/acceptance/InterviewAcceptance.stories.tsx',
  'src/renderer/app/__storybooks__/acceptance/ReviewAcceptance.stories.tsx',
  'src/renderer/app/__storybooks__/acceptance/AboutAcceptance.stories.tsx',
  'src/renderer/app/__storybooks__/acceptance/AcceptanceOverview.mdx',
] as const;

/** 中文：目录内仅这些共享模块可被验收入口依赖。 */
export const ACCEPTANCE_SHARED_MODULES = [
  'src/renderer/app/__storybooks__/acceptance/AcceptanceHarness.tsx',
  'src/renderer/app/__storybooks__/acceptance/acceptanceStoryFactory.tsx',
  'src/renderer/app/__storybooks__/acceptance/prepareInterviewScene.ts',
  'src/renderer/app/__storybooks__/acceptance/prepareAcceptanceScene.ts',
  'src/renderer/app/__storybooks__/acceptance/AcceptanceMatrixDocs.tsx',
  'src/renderer/dev/storybook/fixtures/knowledgeImportMemoryStorage.ts',
] as const;

/** 中文：验收基础样式仅可加载正式编译产物与主题源。 */
export const ACCEPTANCE_STYLES = [
  'output.tailwind.css',
  'src/renderer/shared/ui/theme/theme.css',
  '.storybook-acceptance/docs.css',
] as const;
