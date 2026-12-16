// Experimental settings preview; all state is local and no provider is contacted.
import { useState } from 'react';
import { CapabilityCard } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/capability/CapabilityCard';
import type {
  CapabilityCardCopy,
  CapabilityCardView,
} from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/capability/capabilityCardTypes';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { CapabilityHealthPreviewFields } from './CapabilityHealthPreviewFields';
import './capabilityHealthPreview.css';

type Scenario = 'healthy' | 'fallback' | 'unavailable';
interface CapabilityHealthPreviewProps {
  initialScenario?: Scenario;
}
const COPY: CapabilityCardCopy = {
  select: '设为首选',
  selected: '首选',
  source: '来源',
  more: '更多操作',
  modelPlaceholder: '选择模型',
  searchPlaceholder: '搜索模型',
  noResults: '没有匹配的模型',
  details: '详情',
};
const TABS = ['文本模型', 'Embedding', '语音转文本', 'OCR', '语音合成'];

/** Isolated visual scenario for reviewing capability status and fallback settings. */
export function CapabilityHealthPreview({
  initialScenario = 'fallback',
}: CapabilityHealthPreviewProps) {
  const [scenario, setScenario] = useState<Scenario>(initialScenario);
  const [enabled, setEnabled] = useState(true);
  const [cloud, setCloud] = useState(true);
  const [preferred, setPreferred] = useState<'ollama' | 'deepseek'>('ollama');
  const [tab, setTab] = useState('文本模型');
  const primaryUnavailable = scenario !== 'healthy';
  const card = (id: 'ollama' | 'deepseek'): CapabilityCardView => {
    const isPreferred = id === preferred;
    const failed = isPreferred
      ? primaryUnavailable
      : scenario === 'unavailable';
    return {
      id,
      domain: 'ai',
      title: id === 'ollama' ? 'Ollama' : 'DeepSeek',
      attributes: { 'data-preview-provider': id },
      sourceOptions: [{ value: 'byok', label: 'BYOK' }],
      selection: { selected: isPreferred, visible: false },
      fields: [],
      access: { kind: 'byok' },
      status: {
        label: failed ? '服务不可用' : '服务可用',
        tone: failed ? 'warning' : 'success',
      },
      footerActions: [{ id: 'validate', label: '验证', variant: 'secondary' }],
    };
  };
  return (
    <main className="capability-health-preview min-h-screen bg-[var(--ui-surface-base)] text-foreground">
      <div className="capability-health-preview__layout">
        <aside className="capability-health-preview__sidebar">
          <strong>设置</strong>
          <p>账户与计费</p>
          <p>通用与外观</p>
          <p className="capability-health-preview__nav-active">AI 服务</p>
          <p>语音与采集</p>
          <p>面试与记忆</p>
          <p>快捷键</p>
          <p>高级与诊断</p>
        </aside>
        <div className="capability-health-preview__content">
          <div
            className="capability-health-preview__controls"
            aria-label="实验控制"
          >
            <span>实验控制</span>
            <button type="button" onClick={() => setScenario('healthy')}>
              首选可用
            </button>
            <button type="button" onClick={() => setScenario('fallback')}>
              切换备选
            </button>
            <button type="button" onClick={() => setScenario('unavailable')}>
              全部不可用
            </button>
          </div>
          <h1>AI 服务</h1>
          <GroupTitle
            title="提供方设置"
            description="验证可用提供方并选择当前首选。"
          />
          <div
            className="capability-health-preview__tabs"
            role="tablist"
            aria-label="AI 能力"
          >
            {TABS.map(item => (
              <button
                type="button"
                role="tab"
                aria-selected={item === tab}
                key={item}
                onClick={() => setTab(item)}
              >
                {item}
              </button>
            ))}
          </div>
          {tab === '文本模型' ? (
            <div className="capability-health-preview__cards">
              {(['ollama', 'deepseek'] as const).map(id => (
                <div
                  key={id}
                  // biome-ignore lint/a11y/useSemanticElements: A group can contain independently interactive controls.
                  role="group"
                  aria-label={`${id === 'ollama' ? 'Ollama' : 'DeepSeek'} 服务商卡片`}
                  aria-describedby={`preview-selection-${id}`}
                  // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard selection cannot nest a button around other controls.
                  tabIndex={0}
                  onClick={event => {
                    if (
                      event.target instanceof Element &&
                      event.target.closest(
                        'button, select, input, textarea, a, [role="button"]'
                      )
                    )
                      return;
                    setPreferred(id);
                  }}
                  onKeyDown={event => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === 'Enter' || event.key === ' ')
                    ) {
                      event.preventDefault();
                      setPreferred(id);
                    }
                  }}
                >
                  <span id={`preview-selection-${id}`} className="sr-only">
                    {preferred === id ? '已选择' : '未选择'}
                  </span>
                  <CapabilityCard
                    view={card(id)}
                    copy={COPY}
                    onIntent={intent => {
                      if (intent.type === 'select') setPreferred(id);
                    }}
                  />
                  <CapabilityHealthPreviewFields provider={id} />
                </div>
              ))}
            </div>
          ) : (
            <div className="capability-health-preview__empty">
              {tab}的服务商卡片沿用相同的选择方式。
            </div>
          )}
          <section className="space-y-4 capability-health-preview__settings">
            <GroupTitle
              title="服务可用性"
              description="管理首选服务不可用时的处理方式。"
            />
            <div
              className={[
                'space-y-6 rounded-xl px-4 py-4 sm:px-5',
                UI_SURFACE.surface1,
                UI_SURFACE.ring,
              ].join(' ')}
            >
              <label className="flex items-center justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    自动切换可用服务
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    首选不可用时，按服务商顺序使用可用备选；首选恢复后，新请求自动切回。
                  </span>
                </span>
                <span className="relative inline-flex items-center">
                  <input
                    aria-label="自动切换可用服务"
                    type="checkbox"
                    checked={enabled}
                    onChange={event => setEnabled(event.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
                  <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
                </span>
              </label>
              <label className="flex items-center justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    允许从本地切换到云端
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    切换后，问题、回答和上下文可能发送至云端服务商。
                  </span>
                </span>
                <span className="relative inline-flex items-center">
                  <input
                    aria-label="允许从本地切换到云端"
                    type="checkbox"
                    checked={cloud}
                    disabled={!enabled}
                    onChange={event => setCloud(event.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)] peer-disabled:opacity-40" />
                  <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4 peer-disabled:opacity-40" />
                </span>
              </label>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
