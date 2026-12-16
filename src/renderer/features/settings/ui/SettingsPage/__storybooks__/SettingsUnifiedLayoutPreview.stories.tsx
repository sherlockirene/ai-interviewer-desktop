// Unified settings layout preview story.
import type { Meta, StoryObj } from '@storybook/react-vite';

const pageClassName = 'min-h-screen bg-zinc-950 px-6 py-5 text-zinc-100';
const sectionClassName =
  'rounded-xl border border-white/8 bg-zinc-900/45 p-4 backdrop-blur-sm';
const sectionTitleClassName =
  'select-text text-xs font-semibold uppercase tracking-wide text-zinc-400';
const sectionDescClassName = 'mt-1 select-text text-xs text-zinc-500';
const fieldGridClassName = 'grid gap-3 md:grid-cols-2 xl:grid-cols-3';
const fieldClassName = 'min-w-0';
const labelClassName =
  'mb-1 block select-text truncate whitespace-nowrap text-[11px] font-medium text-zinc-400';
const inputClassName = [
  'h-8 w-full rounded-md border border-white/9 bg-zinc-900/45 px-2 text-sm text-zinc-100',
  'transition-colors duration-150',
  'hover:border-white/14 hover:bg-zinc-900/55',
  'focus:border-blue-400/45 focus:outline-none focus:ring-1 focus:ring-blue-400/22',
].join(' ');
const selectClassName = [
  inputClassName,
  'appearance-none pr-7',
].join(' ');

const sectionHeaderClassName =
  'flex items-start justify-between gap-3 border-b border-white/6 pb-2';
const switchTrackClassName =
  'relative inline-flex h-5 w-9 shrink-0 rounded-full bg-emerald-400/30';
const switchKnobClassName =
  'absolute left-4 top-0.5 h-4 w-4 rounded-full bg-zinc-100';

const Field = ({
  label,
  value,
  isSelect = false,
}: {
  label: string;
  value: string;
  isSelect?: boolean;
}) => {
  return (
    <div className={fieldClassName}>
      <span className={labelClassName} title={label}>
        {label}
      </span>
      {isSelect ? (
        <div className="relative">
          <select className={selectClassName} defaultValue={value}>
            <option value={value}>{value}</option>
            <option value="备用选项 A">备用选项 A</option>
            <option value="备用选项 B">备用选项 B</option>
          </select>
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
            ▾
          </span>
        </div>
      ) : (
        <input className={inputClassName} defaultValue={value} />
      )}
    </div>
  );
};

const SwitchRow = ({
  label,
}: {
  label: string;
}) => {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/6 pb-2">
      <span className="select-text truncate whitespace-nowrap text-[12px] text-zinc-300" title={label}>
        {label}
      </span>
      <span className={switchTrackClassName}>
        <span className={switchKnobClassName} />
      </span>
    </div>
  );
};

const UnifiedLayoutPreview = () => {
  return (
    <div className={pageClassName}>
      <div className="mx-auto max-w-7xl space-y-4">
        <header>
          <h1 className="select-text text-sm font-semibold tracking-tight">
            Settings 全局统一布局预览（多列）
          </h1>
          <p className="mt-1 select-text text-xs text-zinc-500">
            统一为单层 section + 多列字段网格，key 单行，value 紧凑控件。
          </p>
        </header>

        <section className={sectionClassName}>
          <div className={sectionHeaderClassName}>
            <div>
              <h2 className={sectionTitleClassName}>高级设置</h2>
              <p className={sectionDescClassName}>行为参数与输出策略。</p>
            </div>
          </div>
          <div className="mt-3 space-y-3">
            <div className={fieldGridClassName}>
              <Field label="自动提交静默时长 (ms)" value="900" />
              <Field label="自动提交最少字符数" value="6" />
              <Field label="AI 请求超时 (ms)" value="30000" />
              <Field
                label="问题清洗"
                value="基础清洗（推荐）"
                isSelect
              />
              <Field label="腾讯句窗长度 (秒，最大 60)" value="60" />
              <Field label="VAD 引擎" value="Energy（当前默认）" isSelect />
            </div>
          </div>
        </section>

        <section className={sectionClassName}>
          <div className={sectionHeaderClassName}>
            <div>
              <h2 className={sectionTitleClassName}>流式输出性能</h2>
              <p className={sectionDescClassName}>更新间隔与节流策略。</p>
            </div>
          </div>
          <div className="mt-3 space-y-3">
            <SwitchRow label="启用自适应节流" />
            <div className={fieldGridClassName}>
              <Field label="模式" value="平衡模式" isSelect />
              <Field label="正文更新间隔 (ms)" value="30" />
              <Field label="推理更新间隔 (ms)" value="50" />
            </div>
          </div>
        </section>

        <section className={sectionClassName}>
          <div className={sectionHeaderClassName}>
            <div>
              <h2 className={sectionTitleClassName}>Provider Settings</h2>
              <p className={sectionDescClassName}>Provider、Model 与 BYOK。</p>
            </div>
          </div>
          <div className="mt-3 space-y-3">
            <div className={fieldGridClassName}>
              <Field label="BYOK Profile" value="default" isSelect />
              <Field label="AI Provider" value="Ollama" isSelect />
              <Field label="Text Model" value="gemma3:1b" isSelect />
              <Field label="Key Label" value="default1" />
              <Field label="API Base URL" value="http://127.0.0.1:11434" />
              <Field label="Embedding Model" value="nomic-embed-text" isSelect />
            </div>
          </div>
        </section>

        <section className={sectionClassName}>
          <div className={sectionHeaderClassName}>
            <div>
              <h2 className={sectionTitleClassName}>Memory Section</h2>
              <p className={sectionDescClassName}>短期/长期记忆与知识库。</p>
            </div>
          </div>
          <div className="mt-3 space-y-3">
            <SwitchRow label="启用 Short-term Memory" />
            <SwitchRow label="启用 Interview Context" />
            <div className={fieldGridClassName}>
              <Field label="短期记忆轮数" value="3" />
              <Field label="长期召回 Top K" value="5" />
              <Field label="知识库默认搜索策略" value="语义检索" isSelect />
            </div>
          </div>
        </section>

        <section className={sectionClassName}>
          <div className={sectionHeaderClassName}>
            <div>
              <h2 className={sectionTitleClassName}>验证设置</h2>
              <p className={sectionDescClassName}>文本 / STT / OCR 验证入口。</p>
            </div>
          </div>
          <div className="mt-3">
            <div className={fieldGridClassName}>
              <Field label="文本模型验证提供商" value="OpenAI URL" isSelect />
              <Field label="OpenAI Base URL" value="https://api.openai.com/v1" />
              <Field label="STT 验证提供商" value="tencent-asr" isSelect />
              <Field label="Tencent Secret ID" value="***" />
              <Field label="Tencent Secret Key" value="***" />
              <Field label="OCR 验证提供商" value="none" isSelect />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

const meta = {
  title: 'Components/SettingsPage/UnifiedLayoutPreview',
  component: UnifiedLayoutPreview,
  tags: ['autodocs'],
} satisfies Meta<typeof UnifiedLayoutPreview>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Preview: Story = {};
