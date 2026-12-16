// 预算控件表达业务意图，通过既有设置动作提交，不复制全局默认。
// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskGenerationBudgetControl } from '../TaskGenerationBudgetControl';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import i18n from 'i18n';

const text = {
  resourceSettings: '最大生成 Token',
  automaticBudget: '跟随默认',
  customBudget: '自定义',
  maxGeneration: '生成上限',
  contextWindow: '高级上下文窗口',
  modelCapabilityUnknown: '模型上限未知',
  effectiveBudget: '有效值',
  budgetHelp: '思考与回答合计',
  unsupportedBudget: '不支持总生成上限',
  defaultBudget: '默认生成上限',
  clampedBudget: '已按模型能力限制调整有效值',
};
describe('TaskGenerationBudgetControl', () => {
  it('分离式思考预算展示正文剩余额度，不只显示总额度', () => {
    const { container } = render(<TaskGenerationBudgetControl
      taskType="interview-answer" providerId="aliyun" modelId="qwen3-8b"
      defaultMaxOutputTokens={8192} reasoning={{ mode: 'enabled', budgetTokens: 8191 }}
      modelCapability={{ generationLimit: 'separate', maxOutputTokens: 32768,
        reasoning: { supported: true, defaultEnabled: true, maxBudgetTokens: 16384 } }}
      text={text} onChange={vi.fn()} />);
    expect(container.querySelector('[data-ai-task-answer-budget]')?.textContent ?? '').toMatch(/1 (Token|Tokens)/);
  });
  it.each(['zh-CN', 'en'])('%s 协议未知时不能宣称预算生效，设置保持不变', async language => {
    const previous = i18n.language;
    try {
      await i18n.changeLanguage(language);
      const onChange = vi.fn();
      const { container } = render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="custom-provider" modelId="unknown-model"
        defaultMaxOutputTokens={8192} text={text} onChange={onChange} />);
      expect(screen.getByText(text.unsupportedBudget)).toBeTruthy();
      expect(screen.queryByText(i18n.t('page.providerSettings.available.taskModelOverrides.outputLimitUnknown', { ns: 'settings' }))).toBeNull();
      expect(container.querySelector('[data-ai-model-output-capacity]')).toBeNull();
      expect(container.textContent).not.toMatch(/当前生成预算仍生效|current generation budget still applies/);
      expect(container.querySelector('[data-ai-task-resource-capability]')).toBeNull();
      expect(onChange).not.toHaveBeenCalled();
    } finally {
      cleanup();
      await i18n.changeLanguage(previous);
    }
  });
  it.each(['zh-CN', 'en'])('%s 数值上限未知但协议可执行时仍解释预算生效', async language => {
    const previous = i18n.language;
    try {
      await i18n.changeLanguage(language);
      const { container } = render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="ollama" modelId="unknown-limit"
        defaultMaxOutputTokens={8192} text={text} onChange={vi.fn()} />);
      expect(container.textContent).toMatch(/当前生成预算仍生效|current generation budget still applies/);
      expect(container.querySelector('[data-ai-task-resource-capability]')?.textContent).toContain('8192');
      expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
    } finally {
      cleanup();
      await i18n.changeLanguage(previous);
    }
  });
  it('协议只限制回答且开启思考时提前展示不可执行，预算意图不改写', () => {
    const onChange = vi.fn();
    render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="deepseek" modelId="model"
      defaultMaxOutputTokens={8192} modelCapability={{ generationLimit: 'answer',
        reasoning: { supported: true, defaultEnabled: true }, maxOutputTokens: 65536 }}
      text={text} onChange={onChange} />);
    expect(screen.getByText(text.unsupportedBudget)).toBeTruthy();
    expect(screen.queryByText(/有效值/)).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
  it('设置页用相同公共计算显示思考模式的实际分配总额', () => {
    const { container } = render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="aliyun" modelId="qwen3-max"
      defaultMaxOutputTokens={8192} reasoning={{ mode: 'enabled' }}
      modelCapability={{ maxOutputTokens: 65536, reasoning: { maxOutputTokens: 1024, maxBudgetTokens: 81920 } }}
      text={text} onChange={vi.fn()} />);
    expect(container.querySelector('[data-ai-task-resource-capability]')?.textContent).toContain('5120');
  });
  it('正常状态只显示简洁生效值，不重复展示模型容量说明', () => {
    const { container } = render(
      <TaskGenerationBudgetControl
        taskType="interview-answer"
        providerId="aliyun"
        modelId="qwen3-max"
        defaultMaxOutputTokens={8192}
        modelCapability={{
          generationLimit: 'total',
          maxOutputTokens: 65536,
          contextWindowTokens: 262144,
        }}
        text={text}
        onChange={vi.fn()}
      />
    );
    expect(
      container.querySelector('[data-ai-task-resource-capability]')?.textContent
    ).toMatch(/有效值 · 8192 (Token|Tokens)/);
    expect(container.querySelector('[data-ai-model-context-capacity]')).toBeNull();
    expect(container.querySelector('[data-ai-model-output-capacity]')).toBeNull();
    expect(container.querySelector('[data-ai-task-inherited-budget]')).toBeNull();
    expect(container.textContent).not.toContain(text.budgetHelp);
  });
  it('自动窗口显示的是可用限制而非已经分配的运行窗口', () => {
    const { container } = render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="ollama" modelId="model" defaultMaxOutputTokens={8192} modelCapability={{ contextWindowTokens: 131072, runtimeContextWindowConfigurable: true }} text={text} onChange={vi.fn()} />);
    expect(container.querySelector('[data-ai-task-window-effective]')?.textContent).toMatch(/自动|Automatic/);
    expect(container.querySelector('[data-ai-model-output-capacity]')).toBeNull();
    expect(container.textContent).not.toMatch(/实际运行窗口按请求需要确定|runtime sizing follows request needs/);
  });
  it.each(['aliyun', 'deepseek'])('%s 继承时只展示简洁生效额度', providerId => {
    const onChange = vi.fn();
    const { container } = render(<TaskGenerationBudgetControl taskType="interview-answer" providerId={providerId} modelId="model" defaultMaxOutputTokens={8192} modelCapability={{ generationLimit: 'total', contextWindowTokens: 1048576, maxOutputTokens: 393216 }} text={text} onChange={onChange} />);
    expect(container.querySelector('[data-ai-model-context-capacity]')).toBeNull();
    expect(container.querySelector('[data-ai-model-output-capacity]')).toBeNull();
    expect(container.querySelector('[data-ai-task-inherited-budget]')).toBeNull();
    expect(container.querySelector('[data-ai-task-resource-capability]')?.textContent).toContain('8192');
    expect(screen.queryByRole('spinbutton', { name: text.maxGeneration })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
  it('未知能力仍可显式恢复自动预算，不保留隐藏的旧窗口', () => {
    const onChange = vi.fn();
    render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="ollama" modelId="model"
      defaultMaxOutputTokens={8192} override={{ maxOutputTokens: 2048, contextWindowTokens: 11111111111, inputCeilingTokens: 4000 }}
      text={text} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: text.automaticBudget }));
    expect(onChange).toHaveBeenCalledWith({ inputCeilingTokens: 4000 });
  });
  it.each(SUPPORTED_AI_TASK_TYPES)('%s 上限未知时隐藏数字和滑块，保留原预算且不改写', taskType => {
    const onChange = vi.fn();
    render(<TaskGenerationBudgetControl taskType={taskType} providerId="ollama" modelId="model"
      defaultMaxOutputTokens={8192} override={{ maxOutputTokens: 2048, contextWindowTokens: 11111111111 }}
      text={text} onChange={onChange} />);
    expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
    expect(screen.queryAllByRole('slider')).toHaveLength(0);
    expect(screen.queryByRole('option', { name: text.customBudget })).toBeNull();
    expect(screen.getByText(/2048/)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });
  it('只知道窗口时仅显示窗口编辑，不推导生成上限', () => {
    render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="ollama" modelId="model"
      defaultMaxOutputTokens={8192} override={{ maxOutputTokens: 2048 }}
      modelCapability={{ contextWindowTokens: 131072 }} text={text} onChange={vi.fn()} />);
    expect(screen.queryByRole('spinbutton', { name: text.maxGeneration })).toBeNull();
    expect(screen.getByRole('switch', { name: /Custom context|自定义上下文/ })).toBeTruthy();
  });
  it('只知道输出时仅显示生成编辑', () => {
    render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="deepseek" modelId="model"
      defaultMaxOutputTokens={8192} override={{ maxOutputTokens: 2048 }}
      modelCapability={{ maxOutputTokens: 393216 }} text={text} onChange={vi.fn()} />);
    expect(screen.getByRole('slider', { name: text.maxGeneration })).toBeTruthy();
    expect(screen.queryByRole('spinbutton', { name: text.contextWindow })).toBeNull();
  });
  it('高级窗口显示裁剪后的有效值，并提供同页默认设置入口', () => {
    const { container } = render(
      <TaskGenerationBudgetControl
        taskType="interview-answer"
        providerId="ollama"
        modelId="model"
        defaultMaxOutputTokens={1024}
        override={{ contextWindowTokens: 12000 }}
        modelCapability={{ contextWindowTokens: 8000 }}
        text={text}
        onChange={vi.fn()}
      />
    );
    expect(
      container.querySelector('[data-ai-task-window-effective]')?.textContent
    ).toContain('8000');
    const target = document.createElement('input');
    target.id = 'ai-default-generation-limit';
    target.scrollIntoView = vi.fn();
    document.body.append(target);
    window.location.hash = '/main/settings';
    fireEvent.click(screen.getByRole('button', { name: text.defaultBudget }));
    expect(window.location.hash).toBe('#/main/settings');
    expect(document.activeElement).toBe(target);
    expect(target.scrollIntoView).toHaveBeenCalledOnce();
    target.remove();
  });
  it('不能确认模型支持合计限制时明确提示但不改写设置', () => {
    const onChange = vi.fn();
    render(
      <TaskGenerationBudgetControl
        taskType="interview-answer"
        providerId="volcengine"
        modelId="unknown"
        defaultMaxOutputTokens={8192}
        text={text}
        onChange={onChange}
      />
    );
    expect(screen.getByText(text.unsupportedBudget)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });
  afterEach(cleanup);
  it('恢复继承与显式小窗口冲突时不保存并提示', () => {
    const onChange = vi.fn();
    render(
      <TaskGenerationBudgetControl
        taskType="interview-answer"
        providerId="ollama"
        modelId="model"
        defaultMaxOutputTokens={8192}
        override={{ maxOutputTokens: 1024, contextWindowTokens: 2048 }}
        modelCapability={{ maxOutputTokens: 8192, contextWindowTokens: 16000 }}
        text={text}
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByRole('switch', { name: /Follow default generation|跟随默认生成/ }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeTruthy();
  });
  it.each(['ollama', 'aliyun', 'deepseek', 'openai'])('%s 所有可点击节点在公共合法范围中，越界历史值不会自动改写', providerId => {
    const onChange = vi.fn();
    const { rerender } = render(<TaskGenerationBudgetControl taskType="interview-answer" providerId={providerId} modelId="model" defaultMaxOutputTokens={1024} override={{ maxOutputTokens: 1024 }} modelCapability={{ generationLimit: 'total', reasoning: { supported: false }, maxOutputTokens: 2048, contextWindowTokens: 16000 }} text={text} onChange={onChange} />);
    expect(screen.queryByRole('spinbutton')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${text.maxGeneration}：2048` }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ maxOutputTokens: 2048 });
    rerender(<TaskGenerationBudgetControl taskType="interview-answer" providerId={providerId} modelId="model" defaultMaxOutputTokens={1024} override={{ maxOutputTokens: 2049 }} modelCapability={{ generationLimit: 'total', reasoning: { supported: false }, maxOutputTokens: 2048, contextWindowTokens: 16000 }} text={text} onChange={onChange} />);
    expect(screen.queryByRole('button', { name: `${text.maxGeneration}：2049` })).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it('上下文节点遵守生成额度最低容量，关闭仅清理窗口覆盖', () => {
    const onChange = vi.fn();
    render(<TaskGenerationBudgetControl taskType="interview-answer" providerId="ollama" modelId="model" defaultMaxOutputTokens={1024} override={{ contextWindowTokens: 8000 }} modelCapability={{ contextWindowTokens: 16000 }} text={text} onChange={onChange} />);
    const slider = screen.getByRole('slider', { name: /Custom context|自定义上下文/ });
    expect(slider.getAttribute('aria-valuetext')).toBe('8000');
    fireEvent.change(slider, { target: { value: slider.getAttribute('max') } });
    expect(onChange).toHaveBeenCalledWith({ contextWindowTokens: 16000 });
    fireEvent.click(screen.getByRole('switch', { name: /Custom context|自定义上下文/ }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
  it('继承显示实际默认且不保存默认副本', () => {
    const onChange = vi.fn();
    render(
      <TaskGenerationBudgetControl
        taskType="interview-answer"
        providerId="ollama"
        modelId="model"
        defaultMaxOutputTokens={1234}
        modelCapability={{ maxOutputTokens: 8192, contextWindowTokens: 16000 }}
        text={text}
        onChange={onChange}
      />
    );
    expect(screen.getAllByText(/1234/).length).toBeGreaterThan(0);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('switch', { name: /Follow default generation|跟随默认生成/ }));
    expect(onChange).toHaveBeenCalledWith({ maxOutputTokens: 1234 });
  });
  it('恢复继承只移除生成覆盖，保留窗口和迁移输入限制', () => {
    const onChange = vi.fn();
    render(
      <TaskGenerationBudgetControl
        taskType="interview-answer"
        providerId="ollama"
        modelId="model"
        defaultMaxOutputTokens={1234}
        override={{
          maxOutputTokens: 2000,
          contextWindowTokens: 8000,
          inputCeilingTokens: 4000,
        }}
        modelCapability={{ maxOutputTokens: 8192, contextWindowTokens: 16000 }}
        text={text}
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByRole('switch', { name: /Follow default generation|跟随默认生成/ }));
    expect(onChange).toHaveBeenCalledWith({
      contextWindowTokens: 8000,
      inputCeilingTokens: 4000,
    });
  });
  it('设置值超出已知模型上限时显示有效裁剪值而不改写设置', () => {
    const onChange = vi.fn();
    render(
      <TaskGenerationBudgetControl
        taskType="interview-answer"
        providerId="ollama"
        modelId="model"
        defaultMaxOutputTokens={8192}
        modelCapability={{ generationLimit: 'total', reasoning: { supported: false }, maxOutputTokens: 2048, contextWindowTokens: 16000 }}
        text={text}
        onChange={onChange}
      />
    );
    expect(screen.getByText(/有效值 · 2048/)).toBeTruthy();
    expect(screen.getByText(text.clampedBudget)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });
});
