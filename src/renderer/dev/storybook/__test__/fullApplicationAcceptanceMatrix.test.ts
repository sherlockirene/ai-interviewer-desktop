import { ACCEPTANCE_SCENES } from '../fullApplicationAcceptanceMatrix';
// 中文：能力登记必须唯一、可定位，并明确未覆盖状态，避免验收目录无序增长。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const matrixPath = resolve(process.cwd(), 'src/renderer/dev/storybook/fullApplicationAcceptanceMatrix.ts');

describe('生产视觉验收能力矩阵', () => {
  it('每个场景声明类型化准备操作，共享执行器不按场景身份特判', async () => {
    const { ACCEPTANCE_SCENES } = await import('../fullApplicationAcceptanceMatrix');
    for (const scene of Object.values(ACCEPTANCE_SCENES)) expect(Reflect.get(scene, 'preparation')).toEqual(expect.objectContaining({kind: expect.any(String)}));
    const factory = readFileSync(resolve(process.cwd(), 'src/renderer/app/__storybooks__/acceptance/acceptanceStoryFactory.tsx'), 'utf8');
    expect(factory).not.toContain("sceneId ===");
  });
  it('提供独立的能力登记源', () => {
    expect(existsSync(matrixPath)).toBe(true);
  });

  it('配置扩容仍限定在生产验收目录，并加载 Docs', () => {
    const config = readFileSync(resolve(process.cwd(), '.storybook-acceptance/main.ts'), 'utf8');
    expect(config).toContain('acceptance/SettingsAcceptance.stories.tsx');
    expect(config).toContain('acceptance/AcceptanceOverview.mdx');
    expect(config).not.toContain('src/**');
  });

  it('场景 ID 唯一，每个能力登记生产入口、验收点和固定链接', async () => {
    const { ACCEPTANCE_SCENES, ACCEPTANCE_GAPS } = await import('../fullApplicationAcceptanceMatrix');
    const scenes = Object.entries(ACCEPTANCE_SCENES);
    expect(scenes.length).toBeGreaterThanOrEqual(18);
    expect(new Set(scenes.map(([, scene]) => scene.storyId)).size).toBe(scenes.length);
    for (const [, scene] of scenes) {
      expect(scene.route).toMatch(/^\//);
      expect(scene.checkpoint.length).toBeGreaterThan(0);
      expect(scene.capability.length).toBeGreaterThan(0);
    }
    expect(ACCEPTANCE_GAPS.some(gap => gap.capability === '原生系统')).toBe(true);
  });

  it('登记持续识别与一句话识别的真实使用态验收入口', async () => {
    const { ACCEPTANCE_SCENES } = await import('../fullApplicationAcceptanceMatrix');
    expect(Reflect.get(ACCEPTANCE_SCENES, 'sttContinuous')).toMatchObject({
      storyId: 'acceptance-interview--stt-continuous',
      route: '/',
      scenario: 'stt-long-running',
      preparation: { kind: 'interview' },
    });
    expect(Reflect.get(ACCEPTANCE_SCENES, 'sttSentence')).toMatchObject({
      storyId: 'acceptance-interview--stt-sentence-capture',
      route: '/',
      scenario: 'stt-sentence-capture',
      preparation: { kind: 'interview' },
    });
  });

  it('软件试用到期场景使用账户验收分组并从应用首页启动', async () => {
    const { ACCEPTANCE_SCENES } = await import('../fullApplicationAcceptanceMatrix');
    expect(Reflect.get(ACCEPTANCE_SCENES, 'softwareTrialExpired')).toMatchObject({
      storyId: 'acceptance-settings--software-trial-expired',
      route: '/',
      scenario: 'software-trial-expired',
      preparation: {
        kind: 'ready',
        target: { kind: 'selector', selector: '[data-testid="software-trial-expired"]' },
      },
    });
  });

  it('所有能力 Story 使用同一宿主且 Docs 不在同窗口挂载多套应用', () => {
    const directory = resolve(process.cwd(), 'src/renderer/app/__storybooks__/acceptance');
    for (const name of ['SettingsAcceptance', 'InterviewAcceptance', 'ReviewAcceptance']) {
      const source = readFileSync(resolve(directory, `${name}.stories.tsx`), 'utf8');
      expect(source).toContain('acceptanceStoryFactory');
      expect(source).not.toMatch(/experimentalStories|videoStories/);
    }
    const docs = readFileSync(resolve(directory, 'AcceptanceOverview.mdx'), 'utf8');
    expect(docs).toContain('AcceptanceMatrixDocs');
    expect(docs).not.toContain('<Description>');
    const docsNavigation = readFileSync(resolve(directory, 'AcceptanceMatrixDocs.tsx'), 'utf8');
    expect(docsNavigation).toContain('href={`./?path=/story/${scene.storyId}`}');
    expect(docsNavigation).toContain('target="_top"');
  });

  it('CSF 为索引提供静态身份，并与矩阵的每个链接同步', async () => {
    const { ACCEPTANCE_SCENES } = await import('../fullApplicationAcceptanceMatrix');
    const directory = resolve(process.cwd(), 'src/renderer/app/__storybooks__/acceptance');
    const names = ['SettingsAcceptance', 'InterviewAcceptance', 'ReviewAcceptance', 'AboutAcceptance'];
    const sources = names.map(name => readFileSync(resolve(directory, `${name}.stories.tsx`), 'utf8')).join('\n');
    for (const scene of Object.values(ACCEPTANCE_SCENES)) {
      expect(sources).toContain(`name: '${scene.label}'`);
      expect(sources).toContain(`id: '${scene.storyId.split('--')[0]}'`);
    }
  });
});


it('登记独立 TTS 设置入口，准备操作点击正式能力页签', () => {
  expect(Reflect.get(ACCEPTANCE_SCENES, 'ttsSettings')).toMatchObject({
    storyId: 'acceptance-settings--tts', route: '/settings',
    preparation: { kind: 'settings', section: 'provider', domain: 'tts' },
  });
});

it('登记复习和考试答案揭晓前自动朗读的正式路径', () => {
  expect(Reflect.get(ACCEPTANCE_SCENES, 'reviewTts')).toMatchObject({
    storyId: 'acceptance-review--review-tts', route: '/review/practice/acceptance-tts-review',
    preparation: { kind: 'question-speech', context: 'review' },
  });
  expect(Reflect.get(ACCEPTANCE_SCENES, 'examTts')).toMatchObject({
    storyId: 'acceptance-review--exam-tts', route: '/review/practice/acceptance-tts-exam',
    scenario: 'tts-exam', preparation: { kind: 'question-speech', context: 'exam' },
  });
});
it('登记完整账户订阅与续费管理的正式页面验收入口', () => {
  expect(Reflect.get(ACCEPTANCE_SCENES, 'accountSubscription')).toMatchObject({
    storyId: 'acceptance-settings--account-subscription',
    route: '/settings',
    scenario: 'account-subscription',
    preparation: {
      kind: 'settings',
      section: 'account',
      ready: {
        kind: 'selector',
        selector: '[data-testid="account-subscription-section"]',
      },
    },
  });
});
it('登记沙箱待签约的正式账户页面验收入口', () => {
  expect(Reflect.get(ACCEPTANCE_SCENES, 'accountSubscriptionSandboxPending')).toMatchObject({
    storyId: 'acceptance-settings--account-subscription-sandbox-pending',
    route: '/settings',
    scenario: 'account-subscription-sandbox-pending',
    preparation: { kind: 'settings', section: 'account' },
  });
});
it('登记 Local OCR 正式设置入口，不以组件样例代替应用路由',()=>{
 expect(Reflect.get(ACCEPTANCE_SCENES,'ocrSettings')).toMatchObject({storyId:'acceptance-settings--ocr',route:'/settings',preparation:{kind:'settings',section:'provider',domain:'ocr'}});
});
it('登记知识导入的待确认预览与部分确认失败正式设置路径', () => {
  expect(Reflect.get(ACCEPTANCE_SCENES, 'knowledgeSourceReady')).toMatchObject({
    storyId: 'acceptance-settings--knowledge-source-ready', scenario: 'knowledge-source-ready',
    preparation: { kind: 'settings', section: 'knowledge-base', ready: { kind: 'selector', selector: '[data-testid="knowledge-base-row-story-ready"]' } },
  });
  expect(Reflect.get(ACCEPTANCE_SCENES, 'knowledgeImportAwaitingConfirmation')).toMatchObject({
    capability: '设置',
    storyId: 'acceptance-settings--knowledge-import-awaiting-confirmation',
    route: '/settings',
    scenario: 'knowledge-import-awaiting-confirmation',
    preparation: {
      kind: 'settings',
      section: 'knowledge-base',
      ready: { kind: 'selector', selector: '[data-knowledge-import-preview]' },
    },
  });
  expect(Reflect.get(ACCEPTANCE_SCENES, 'knowledgeImportFailedPartial')).toMatchObject({
    capability: '设置',
    storyId: 'acceptance-settings--knowledge-import-failed-partial',
    route: '/settings',
    scenario: 'knowledge-import-failed-partial',
    preparation: {
      kind: 'settings',
      section: 'knowledge-base',
      ready: {
        kind: 'selector',
        selector: '[data-testid="knowledge-import-item-a7d9e42a-2c61-48ba-88c1-bc8365b57ff0"]',
      },
    },
  });
  expect(Reflect.get(ACCEPTANCE_SCENES, 'knowledgeImportPaused')).toMatchObject({
    capability: '设置',
    storyId: 'acceptance-settings--knowledge-import-paused',
    route: '/settings',
    scenario: 'knowledge-import-paused',
    preparation: {
      kind: 'settings',
      section: 'knowledge-base',
      ready: {
        kind: 'selector',
        selector:
          '[data-testid="knowledge-import-item-1548a357-bb91-4f92-81a6-9fb2c42c44b8"]',
      },
    },
  });
});
it('登记简历与岗位通过正式工作台入口上传的文件导入验收路径', () => {
  expect(Reflect.get(ACCEPTANCE_SCENES, 'contextDocumentImport')).toMatchObject({
    capability: '面试上下文',
    storyId: 'acceptance-interview--context-document-import',
    route: '/',
    scenario: 'context-document-import',
    preparation: { kind: 'interview' },
    checkpoint: '通过正式简历和岗位文件入口导入图片，由就绪的 Local OCR 自动识别并进入资料已导入状态',
  });
});
