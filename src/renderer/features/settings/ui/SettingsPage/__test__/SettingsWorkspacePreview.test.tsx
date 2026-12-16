// @vitest-environment jsdom
// 中文：验证整页视觉原型的导航、搜索和按需展开，不访问正式设置或外部服务。
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsWorkspacePreview } from '../__storybooks__/SettingsWorkspacePreview';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('AI 凭据动作集中在能力导航之前，并展示已保存数量', () => {
  render(<SettingsWorkspacePreview initialCategory="ai" />);

  const actions = screen.getByTestId('ai-credential-actions');
  const navigation = screen.getByTestId('ai-domain-nav');

  expect(actions.textContent).toContain('服务凭据');
  expect(actions.textContent).toContain('已保存 4 份');
  expect(
    within(screen.getByTestId('ai-credential-manager')).getByRole('button')
  ).toBeDefined();
  expect(
    within(actions).getByRole('button', { name: '添加凭据' })
  ).toBeDefined();
  expect(
    actions.compareDocumentPosition(navigation) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(screen.queryByText(/示例凭据/)).toBeNull();
});

it('紧凑图标导航在 Storybook 中保持自然宽度且能切换能力页', () => {
  render(
    <SettingsWorkspacePreview
      initialCategory="ai"
      aiNavigationStyle="compact-icons"
    />
  );
  const navigation = screen.getByTestId('ai-domain-nav');
  const embeddingTab = within(navigation).getByRole('tab', {
    name: 'Embedding',
  });

  expect(navigation.getAttribute('data-navigation-style')).toBe(
    'compact-icons'
  );
  expect(embeddingTab.getAttribute('aria-controls')).toBe(
    'settings-service-panel-embedding'
  );
  expect(embeddingTab.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
    'true'
  );
  fireEvent.click(embeddingTab);
  expect(embeddingTab.getAttribute('aria-selected')).toBe('true');
});

it('紧凑 AI 预览用整卡选中状态标明唯一选中服务，且健康状态仍独立显示', () => {
  render(
    <SettingsWorkspacePreview
      initialCategory="ai"
      aiNavigationStyle="compact-icons"
    />
  );

  const textSection = screen.getByTestId('settings-llm-section');
  const selectedCards = () => textSection.querySelectorAll('article[data-selected="true"]');
  expect(selectedCards()).toHaveLength(1);
  const current = selectedCards()[0];
  expect(current.textContent).toContain('当前使用');
  expect(current.querySelector('[data-testid="provider-card-health-indicator"]')).not.toBeNull();
  const other = textSection.querySelector('article[data-selected="false"][tabindex="0"]')!;
  expect(other).not.toBeNull();
  const nextId = other.getAttribute('data-card-id');
  fireEvent.click(other);
  expect(selectedCards()).toHaveLength(1);
  expect(selectedCards()[0].getAttribute('data-card-id')).toBe(nextId);
  expect(selectedCards()[0].textContent).toContain('当前使用');

});

it('所有 AI 能力集中在同一入口，每个能力页均可添加与管理 BYOK', () => {
  render(<SettingsWorkspacePreview initialCategory="ai" />);
  const navigation = screen.getByTestId('ai-domain-nav');
  for (const name of ['文本模型', '语音转文本', 'Embedding', 'OCR']) {
    fireEvent.click(within(navigation).getByRole('tab', { name }));
    expect(screen.getByRole('button', { name: '添加凭据' })).toBeDefined();
    expect(
      within(screen.getByTestId('ai-credential-manager')).getByRole('button')
    ).toBeDefined();
  }
  fireEvent.click(screen.getByRole('button', { name: '添加凭据' }));
  expect(screen.getByTestId('byok-add-form')).toBeDefined();
});

it('语音行为页面不再重复选择 Provider，跳转到统一服务管理', () => {
  render(<SettingsWorkspacePreview initialCategory="voice" />);
  expect(screen.queryByLabelText('识别服务')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '管理识别服务' }));
  expect(screen.getByRole('tab', { name: '语音转文本' }).getAttribute('aria-selected')).toBe('true');
});

it('凭据管理集中展示已保存凭据，编辑和移除只影响对应 BYOK', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<SettingsWorkspacePreview initialCategory="ai" />);
  fireEvent.click(
    within(screen.getByTestId('ai-credential-manager')).getByRole('button')
  );
  const manager = screen.getByTestId('byok-credential-manager-dialog');
  const deepseek = within(manager).getByRole('heading', { name: 'DeepSeek' });
  const deepseekSection = deepseek.closest('section');
  expect(deepseekSection).not.toBeNull();
  fireEvent.click(
    within(deepseekSection as HTMLElement).getByRole('button', {
      name: /Remove|移除/,
    })
  );
  await waitFor(() =>
    expect(within(manager).queryByText('个人 DeepSeek')).toBeNull()
  );
  expect(screen.getByTestId('ai-credential-actions').textContent).toContain(
    '已保存 3 份'
  );
  expect(within(manager).getByRole('heading', { name: 'OpenAI' })).toBeDefined();
  confirm.mockRestore();
});

it('移除最后一份 BYOK 后对应服务卡片消失，不影响其他服务', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<SettingsWorkspacePreview initialCategory="ai" />);
  fireEvent.click(
    within(screen.getByTestId('ai-credential-manager')).getByRole('button')
  );
  const manager = screen.getByTestId('byok-credential-manager-dialog');
  const deepseek = within(manager).getByRole('heading', { name: 'DeepSeek' });
  const deepseekSection = deepseek.closest('section');
  expect(deepseekSection).not.toBeNull();
  fireEvent.click(
    within(deepseekSection as HTMLElement).getByRole('button', {
      name: /Remove|移除/,
    })
  );
  await waitFor(() =>
    expect(within(manager).queryByText('个人 DeepSeek')).toBeNull()
  );
  fireEvent.click(manager.querySelector('dialog button') as HTMLElement);
  expect(screen.queryByText('DeepSeek', { exact: true })).toBeNull();
  expect(screen.getAllByText('Ollama', { exact: true }).length).toBeGreaterThan(0);
  confirm.mockRestore();
});

it('新增表单能够展示失败和成功，并在管理列表看到新增凭据', async () => {
  render(<SettingsWorkspacePreview initialCategory="ai" />);
  fireEvent.click(screen.getByRole('button', { name: '添加凭据' }));
  fireEvent.click(screen.getByTestId('byok-add-submit'));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('演示验证失败'));
  fireEvent.change(screen.getByTestId('byok-field-openai-apiKey'), { target: { value: 'fictional-preview-only' } });
  fireEvent.click(screen.getByTestId('byok-add-submit'));
  await waitFor(() => expect(screen.getByTestId('byok-add-status').textContent).toMatch(/Saved|已保存/));
  fireEvent.click(screen.getByTestId('byok-add-cancel'));
  fireEvent.click(
    within(screen.getByTestId('ai-credential-manager')).getByRole('button')
  );
  expect(
    within(screen.getByTestId('byok-credential-manager-dialog')).getByText(
      'openai',
      { exact: true }
    )
  ).toBeDefined();
});

it('首次只展示通用设置，账户表单和精细参数不占用首屏', () => {
  render(<SettingsWorkspacePreview />);
  expect(screen.getByRole('heading', { name: '通用与外观' })).toBeDefined();
  expect(screen.queryByLabelText('AI 请求超时')).toBeNull();
  expect(screen.queryByLabelText('账户邮箱')).toBeNull();
});

it('切换分类保留预览设置，回到原页面时正确反映开关状态', () => {
  render(<SettingsWorkspacePreview />);
  const toggle = screen.getByRole('switch', { name: '窗口置顶' });
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole('button', { name: '快捷键' }));
  expect(screen.getByRole('heading', { name: '快捷键' })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: '通用与外观' }));
  const savedToggle = screen.getByRole('switch', {
    name: '窗口置顶',
  }) as HTMLInputElement;
  expect(savedToggle.checked).toBe(true);
});

it('搜索精细参数后直接定位所属分类并展开，空搜索有明确反馈', () => {
  render(<SettingsWorkspacePreview />);
  const search = screen.getByRole('searchbox', { name: '搜索设置' });
  fireEvent.change(search, { target: { value: '超时' } });
  fireEvent.click(screen.getByRole('button', { name: /AI 请求超时/ }));
  expect(screen.getByRole('heading', { name: '高级与诊断' })).toBeDefined();
  expect(screen.getByLabelText('AI 请求超时')).toBeDefined();
  expect(
    screen.getByTestId('setting-request-timeout')
      .getAttribute('data-highlighted')
  ).toBe('true');
  fireEvent.change(search, { target: { value: '不存在的选项' } });
  expect(screen.getByText('没有找到相关设置')).toBeDefined();
});

it('语音页面精细参数默认隐藏，用户展开后可修改', () => {
  render(<SettingsWorkspacePreview initialCategory="voice" />);
  expect(screen.queryByLabelText('一句话音频窗口')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /精细音频参数/ }));
  const input = screen.getByLabelText('一句话音频窗口') as HTMLSelectElement;
  fireEvent.change(input, { target: { value: '30 秒' } });
  expect(input.value).toBe('30 秒');
});

it('模型预览在切换整页分类后保留用户刚选择的模型', () => {
  render(<SettingsWorkspacePreview initialCategory="ai" />);
  fireEvent.click(screen.getAllByTestId('provider-model-trigger')[0]);
  fireEvent.click(screen.getByTestId('provider-model-option-deepseek-v4-pro'));
  fireEvent.click(screen.getByRole('button', { name: '通用与外观' }));
  fireEvent.click(screen.getByRole('button', { name: 'AI 服务' }));
  fireEvent.click(screen.getAllByTestId('provider-model-trigger')[0]);
  expect(screen.getByTestId('provider-model-option-deepseek-v4-pro').getAttribute('aria-selected')).toBe('true');
});

it('权限异常在对应分类内展示，账户加载只影响账户页面', () => {
  const view = render(
    <SettingsWorkspacePreview initialCategory="voice" permissionIssue />
  );
  expect(screen.getByRole('alert').textContent).toContain('系统音频');
  view.unmount();
  render(
    <SettingsWorkspacePreview
      initialCategory="account"
      accountState="loading"
    />
  );
  expect(screen.getByRole('status').textContent).toContain('正在读取账户信息');
  fireEvent.click(screen.getByRole('button', { name: '通用与外观' }));
  expect(screen.getByRole('switch', { name: '窗口置顶' })).toBeDefined();
});
