// 字段单轮廓回归；浏览器计算样式和键盘反馈另以视觉验收覆盖。
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const path = 'src/renderer/shared/ui/theme/themeFields.css';
/** 中文：缺失样式时返回空文本，让红灯来自明确契约断言。 */
const sheet = () => existsSync(path) ? readFileSync(path, 'utf8') : '';

describe('主题字段唯一轮廓', () => {
  it('主题只给显式字段画框，不通过原生标签改变控件形态', () => {
    expect(sheet()).not.toContain('input:not(');
    expect(sheet()).not.toMatch(/\n\s+(?:select|textarea),?\s*\n/);
    expect(sheet()).toContain('.ui-field-bare');
    for (const file of [
      'src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor.tsx',
      'src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx',
    ]) expect(readFileSync(file, 'utf8')).toContain('ui-field-bare');
  });
  it('共享字段和组合外壳有明确标记', () => {
    expect(readFileSync('src/renderer/features/settings/ui/SettingsPage/fieldStyles.ts', 'utf8')).toContain('ui-field');
    expect(readFileSync('src/renderer/features/settings/ui/SettingsPage/sections/behavior/ui/SettingsNumberInput.tsx', 'utf8')).toContain('ui-field-shell');
  });
  it('普通登录输入和语言选择显式接入字段外观', () => {
    const login = readFileSync('src/renderer/features/auth/ui/AuthSessionPanel/ui/AuthSessionLoginForm.tsx', 'utf8');
    const controls = readFileSync('src/renderer/shared/ui/UIControlPanel/UIControlPanel.tsx', 'utf8');
    expect(login).toMatch(/className=\{`ui-field /);
    expect(controls).toContain('ui-field rounded-md');
  });
  it('登录校验错误通过语义属性接入唯一错误轮廓', () => {
    const form = readFileSync('src/renderer/features/auth/ui/AuthSessionPanel/ui/AuthSessionLoginForm.tsx', 'utf8');
    expect(form).toContain('aria-invalid={emailHasError}');
    expect(form).toContain('aria-invalid={passwordHasError}');
  });
  it('焦点清除重复描边并仅使用原位置内轮廓', () => {
    expect(sheet()).toContain('outline: none');
    expect(sheet()).toContain('box-shadow: inset 0 0 0 2px var(--ui-field-outline)');
    expect(sheet()).toContain('border-color: transparent');
    expect(readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8')).not.toContain(':is(button, input, select):focus-visible');
  });
  it('基础排除规则不叠加选择器权重压过焦点及组合内控件', () => {
    expect(sheet()).not.toMatch(/:not\([^)]*\):not\(/);
  });
  it('鼠标悬停不能重新叠回聚焦字段的常态边框', () => {
    expect(sheet()).toContain('):focus:not(:disabled)');
    expect(sheet()).toContain('transition-property: background-color, color');
  });
  it('数字内部输入不画第二圈，按钮保留局部键盘提示', () => {
    expect(sheet()).toContain('.ui-field-shell input');
    expect(sheet()).toContain('box-shadow: none');
    expect(sheet()).toContain('.ui-field-shell button:focus-visible');
    expect(sheet()).toContain('.ui-field-shell input:focus');
  });
  it('错误优先于主题色，禁用不加入悬停样式', () => {
    expect(sheet()).toContain('[aria-invalid="true"]');
    expect(sheet()).toContain('[data-invalid="true"]');
    expect(sheet()).toContain('--ui-field-outline: var(--ui-status-error)');
    expect(sheet().replace(/\s/g, '')).toContain('[aria-invalid="true"]:is(:focus,:hover):not(:disabled)');
    expect(sheet()).toContain(':hover:not(:disabled)');
  });
});
