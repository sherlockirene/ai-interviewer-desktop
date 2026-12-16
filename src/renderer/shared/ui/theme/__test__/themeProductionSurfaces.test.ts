// 正式页面配色契约：截图涉及的容器、文字和交互不能继续定义独立色值。
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findColorUses } from '../../../../../../scripts/check-ui-colors';

/** 文件路径为实际运行组件，不使用 Story 副本作为迁移证据。 */
const files = [
  'src/renderer/shared/ui/primitives/DeviceSelect.tsx',
  'src/renderer/features/stt/ui/quickControls/QuickControlsView.tsx',
  'src/renderer/features/stt/ui/SttSourcePermissionStatus.tsx',
  'src/renderer/shared/ui/BehaviorToggles/BehaviorToggles.tsx',
  'src/renderer/shared/ui/UIControlPanel/UIControlPanel.tsx',
  'src/renderer/features/settings/ui/SettingsPage/SettingsPageShell.css',
  'src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionPanelView.tsx',
  'src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor.tsx',
  'src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx',
  'src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters.tsx',
  'src/renderer/features/interview/ui/InterviewEmptyGuide.tsx',
  'src/renderer/features/settings/ui/SettingsPage.tsx',
  'src/renderer/shared/ui/shared/ui/GroupTitle.tsx',
  'src/renderer/features/settings/ui/SettingsPage/sections/quit-confirm/SettingsQuitConfirmSectionSpec.tsx',
];

/** 递归检查正式设置模块，排除测试和演示目录；新增模块自动纳入契约。 */
function settingConsumers(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (entry.name.startsWith('__')) return [];
    const path = `${directory}/${entry.name}`;
    return entry.isDirectory()
      ? settingConsumers(path)
      : /\.(?:tsx?|css)$/.test(entry.name) ? [path] : [];
  });
}

describe('设置模块统一配色', () => {
  it('默认阴影工具类也从中央角色读取颜色，避免框架隐含私有黑色', () => {
    const css = readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8');
    for (const size of ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl']) {
      expect(css).toContain(`--shadow-${size}: var(--ui-shadow-${size})`);
    }
    expect(css).toContain('--ui-shadow-ink:');
  });
  it('代码高亮不能通过第三方固定深色色表绕过主题架构', () => {
    const source = readFileSync('src/renderer/shared/ui/primitives/Markdown.tsx', 'utf8');
    expect(source).not.toContain('vscDarkPlus');
    expect(source).toContain('prismTheme');
  });
  it('状态徽章保持文字与背景可区分，权限主操作采用成对操作色', () => {
    const chips = readFileSync('src/renderer/shared/ui/primitives/ChipCloud.tsx', 'utf8');
    expect(chips).not.toContain("status: 'bg-[var(--ui-status-success)] text-[var(--ui-status-success)]");
    const permission = readFileSync('src/renderer/shared/components/permissions/ScreenPermissionGuide.tsx', 'utf8');
    expect(permission).toContain('bg-[var(--ui-action)]');
    expect(permission).toContain('text-[var(--ui-action-foreground)]');
  });
  it('上下文编辑字段使用单轮廓控件，展示标题仍保持无边框', () => {
    for (const name of ['JobDescriptionInput', 'ResumeUploader', 'StructuredEditForm']) {
      const source = readFileSync(`src/renderer/features/interview/ui/interviewContext/${name}.tsx`, 'utf8');
      expect(source).toContain('ui-field');
    }
    const header = readFileSync('src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx', 'utf8');
    expect(header).toContain('ui-field-bare');
    expect(header).not.toContain('border-b');
  });
  it('共享控件、通知和权限组件不保留固定明暗色值', () => {
    const violations = [
      ...settingConsumers('src/renderer/shared/ui'),
      ...settingConsumers('src/renderer/shared/components'),
    ].filter(file => !file.includes('/theme/')).flatMap(file => findColorUses(file, readFileSync(file, 'utf8')));
    expect(violations.map(use => `${use.file}:${use.color}`)).toEqual([]);
  });
  it('全局装饰、滚动条和音频滑块不另行维护调色板', () => {
    const file = 'src/renderer/globals.css';
    expect(findColorUses(file, readFileSync(file, 'utf8'))).toEqual([]);
  });
  it('面试采集、浮层、时间轴和引导也从中央色表读取颜色', () => {
    const violations = [
      ...settingConsumers('src/renderer/features/interview'),
      ...settingConsumers('src/renderer/features/onboarding'),
    ].flatMap(file => findColorUses(file, readFileSync(file, 'utf8')));
    expect(violations.map(use => `${use.file}:${use.color}`)).toEqual([]);
  });
  it('共享 Modal 不以固定深色回退掩盖未接线宿主', () => {
    const file = 'src/renderer/shared/ui/Modal/Modal.tsx';
    expect(findColorUses(file, readFileSync(file, 'utf8'))).toEqual([]);
  });
  it('回答编辑字段只使用共享轮廓，确认按钮使用成对操作色', () => {
    for (const file of ['interviewerReview/InterviewerFirstQuestionComposer.tsx', 'replayReview/CandidateAnswerEditor.tsx']) {
      const source = readFileSync(`src/renderer/features/interview/ui/${file}`, 'utf8');
      expect(source).toContain('ui-field');
      expect(source).not.toContain('focus:ring-1');
    }
    const dialog = readFileSync('src/renderer/features/interview/ui/replayReview/ReplayConfirmationDialog.tsx', 'utf8');
    expect(dialog).toContain('bg-[var(--ui-action)]');
    expect(dialog).toContain('text-[var(--ui-action-foreground)]');
  });
  it('面试页面的字段、回答、上下文及音频控件不保留私有配色', () => {
    const directories = ['answerArea', 'interviewerReview', 'replayReview', 'interviewContext'];
    const violations = directories.flatMap(directory =>
      settingConsumers(`src/renderer/features/interview/ui/${directory}`)
        .flatMap(file => findColorUses(file, readFileSync(file, 'utf8')))
    );
    expect(violations.map(use => `${use.file}:${use.color}`)).toEqual([]);
  });
  it('面试复盘报告消费中央配色，包括评分图和解释面板', () => {
    const violations = settingConsumers('src/renderer/features/interview/ui/reviewInsights')
      .flatMap(file => findColorUses(file, readFileSync(file, 'utf8')));
    expect(violations.map(use => `${use.file}:${use.color}`)).toEqual([]);
    const diagnosis = readFileSync('src/renderer/features/interview/ui/reviewInsights/CandidateSessionCapabilityDiagnosis.tsx', 'utf8');
    expect(diagnosis).not.toContain('${activeDimensionColor}55');
  });
  it('复盘维度与问题的用户选择跟随操作主题，不改变证据的状态色', () => {
    for (const name of ['CandidateSessionDimensionReport', 'CandidateSessionQuestionReport', 'InterviewerSessionDecisionOverview', 'InterviewerSessionQuestionEvidence', 'SingleCardInsightDetails']) {
      const source = readFileSync(`src/renderer/features/interview/ui/reviewInsights/${name}.tsx`, 'utf8');
      expect(source).toContain('var(--ui-selected-surface)');
      expect(source).toContain('var(--ui-action)');
    }
  });
  it('复习卡片选择使用操作主题色，不借用固定信息色', () => {
    for (const file of [
      'directions/PlanCardSelection.tsx',
      'directions/PlanDestinationDialog.tsx',
      'overview/ReinforcementCardSelectionDialog.tsx',
      'workspace/ReviewPlanSidebarGroup.tsx',
    ]) {
      const source = readFileSync(`src/renderer/features/reviewPlan/ui/${file}`, 'utf8');
      expect(source).not.toContain("'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)]'");
      expect(source).toContain('border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)]');
    }
  });
  it('复习页面及 SVG 和图表全部消费中央角色，不保留独立色源', () => {
    const violations = settingConsumers('src/renderer/features/reviewPlan')
      .flatMap(file => findColorUses(file, readFileSync(file, 'utf8')));
    expect(violations.map(use => `${use.file}:${use.color}`)).toEqual([]);
  });
  it('复习总览预览使用真实主题宿主，不以固定深色背景掩盖浅色迁移', () => {
    const source = readFileSync('src/renderer/features/reviewPlan/ui/overview/__storybooks__/ReviewPlanOverview.stories.tsx', 'utf8');
    expect(source).toContain('ThemeScope');
    expect(source).not.toContain('bg-zinc-950');
  });
  it('账户键盘焦点使用操作色，设备菜单使用弹层色而非字段色', () => {
    const mapper = readFileSync('src/renderer/features/auth/ui/AuthSessionPanel/model/sessionTextMapper.ts', 'utf8');
    expect(mapper).toContain('focus-visible:ring-[var(--ui-action)]');
    const device = readFileSync('src/renderer/shared/ui/primitives/DeviceSelect.tsx', 'utf8');
    expect(device).toContain('bg-[var(--ui-surface-popover)]');
  });
  it('账户摘要的装饰点继承文字颜色，不使用低对比状态底色', () => {
    const source = readFileSync('src/renderer/features/auth/ui/AuthSessionSettingsSection.tsx', 'utf8');
    expect(source).toContain('h-1.5 w-1.5 rounded-full bg-current');
  });
  for (const directory of [
    'src/renderer/features/auth/ui',
    'src/renderer/features/settings/ui/shortcutSettings',
    'src/renderer/features/replay/ui/InterviewReplay',
  ]) {
    for (const file of settingConsumers(directory)) {
      it(`${file} 的账户和快捷键配色由中央色表提供`, () => {
        expect(findColorUses(file, readFileSync(file, 'utf8'))).toEqual([]);
      });
    }
  }
  it('套餐身份通过等级标记消费明暗配对色，不另画固定深色徽章', () => {
    for (const name of ['AuthSessionPlanBadge', 'AuthSessionPlanCrest']) {
      const source = readFileSync(`src/renderer/features/auth/ui/AuthSessionPanel/ui/${name}.tsx`, 'utf8');
      expect(source).toContain('data-plan-tier={tier}');
    }
    const css = readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8');
    expect(css.match(/--ui-plan-pro:\s*#/g)).toHaveLength(2);
    expect(css.match(/--ui-plan-max:\s*#/g)).toHaveLength(2);
  });
  it('开关拇指使用控件专用色，不随浅色正文变成深色', () => {
    for (const file of [...files, ...settingConsumers('src/renderer/features/settings/ui/SettingsPage/sections')]) {
      expect(readFileSync(file, 'utf8')).not.toContain('bg-foreground/80 peer-checked:translate-x-4');
    }
  });
  it('完整语音和记忆预览提供主题配置，支持整页切换验收', () => {
    const source = readFileSync('src/renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsWorkspaceRowsPreview.stories.tsx', 'utf8');
    expect(source).toContain("themePreferences: { mode: 'dark', accent: 'mint' }");
  });
  it('提示词字段使用共享单轮廓，不另叠局部焦点环', () => {
    const source = readFileSync('src/renderer/features/settings/ui/SettingsPage/sections/prompt/SettingsPromptSection.tsx', 'utf8');
    expect(source).toContain('InlineRichTextEditor');
    const editor = readFileSync('src/renderer/shared/ui/documents/InlineRichTextEditor.tsx', 'utf8');
    expect(editor).toContain('border-[var(--ui-border)]');
    expect(editor).toContain('focus-visible:outline-[var(--ui-action)]');
    expect(editor).not.toContain('focus:ring-2');
    expect(source).not.toContain('focus:ring-2');
  });
  it('语音阶段装饰采用明确标识，换主题色不让已隐藏装饰重新出现', () => {
    const source = readFileSync('src/renderer/features/settings/ui/SettingsPage/sections/behavior/ui/SettingsSttTuningPipeline.tsx', 'utf8');
    expect(source.match(/data-group-title-marker/g)).toHaveLength(4);
  });
  it('授权成功的表面与边界来自独立状态色，而非操作主题色', () => {
    const css = readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8');
    expect(css).toMatch(/--ui-status-success-surface:\s*color-mix\(/);
    expect(css).toMatch(/--ui-status-success-border:\s*color-mix\(/);
  });
  for (const file of settingConsumers('src/renderer/features/settings/ui/SettingsPage/sections')) {
    it(`${file} 从中央色表消费颜色`, () => {
      expect(findColorUses(file, readFileSync(file, 'utf8'))).toEqual([]);
    });
  }
});

describe('复盘输入和更新弹层的主题边界', () => {
  it('元数据列数按容器而非整窗宽度决定，窄侧栏不挤成三列', () => {
    const editor = readFileSync('src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx', 'utf8');
    expect(editor).toContain('@container');
    expect(editor).toContain('@min-[640px]:grid-cols-3');
    expect(editor).not.toContain('md:grid-cols-3');
  });
  it('卡片搜索使用单轮廓字段，标题使用无边框编辑语义', () => {
    const search = readFileSync('src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayCardSearch.tsx', 'utf8');
    expect(search).toContain('ui-field');
    expect(search).not.toContain('focus:ring-2');
    const editor = readFileSync('src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx', 'utf8');
    expect(editor).toContain('ui-field-bare');
  });
  it('更新弹层继承局部主题宿主，正式页面仍回退 body', () => {
    const source = readFileSync('src/renderer/features/replay/ui/InterviewReplay/list/UpdateProgressDialog.tsx', 'utf8');
    expect(source).toContain('useContext(ThemePortalHostContext)');
    expect(source).toContain('themeHost === undefined');
  });
});

describe('正式页面主题消费者', () => {
  it('外观单选不被开关 CSS 覆盖，滑块不再定义固定颜色', () => {
    const css = readFileSync('src/renderer/globals.css', 'utf8');
    expect(css).not.toMatch(/input\.sr-only:checked/);
    const head = css.slice(0, css.indexOf('/* 中文：正式快捷键设置布局'));
    expect(findColorUses('src/renderer/globals.css', head)).toEqual([]);
  });
  for (const file of files) {
    it(`${file} 不再包含独立颜色`, () => {
      expect(findColorUses(file, readFileSync(file, 'utf8'))).toEqual([]);
    });
  }
  it('账户菜单、凭据弹层和通用分组的正式 CSS 不保留固定深色', () => {
    const css = readFileSync('src/renderer/globals.css', 'utf8');
    const start = css.indexOf('.settings-account-entry [data-testid="account-entry-morph"]');
    expect(start).toBeGreaterThan(0);
    expect(findColorUses('src/renderer/globals.css', css.slice(start))).toEqual([]);
  });
});
