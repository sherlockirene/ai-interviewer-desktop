// 真实组件组合预览：不连接认证、凭据、模型或通知业务 Store。
import { useState } from 'react';
import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import { Modal } from '../../Modal/Modal';
import { NotificationHost } from '../../NotificationHost/NotificationHost';
import { ThemeScope } from '../ThemeScope';
import type { ThemeAccent, ThemeMode } from '../themeTypes';
import { ThemeAccountPreview } from './ThemeAccountPreview';
import { ThemeCapabilityPreview } from './ThemeCapabilityPreview';
import { ThemeParametersPreview } from './ThemeParametersPreview';

/** 只控制展示外观与演示状态，不代表模型能力配置。 */
export interface ThemeComponentsPreviewProps {
  /** 明暗偏好；system 在预览中按深色展示。 */
  mode: ThemeMode;
  /** 共享操作色，不改变警告、错误与成功的含义。 */
  accent: ThemeAccent;
  /** 正常、处理中或错误的展示夹具。 */
  state: 'normal' | 'processing' | 'error';
}

const TEXT = {
  title: '外观与交互',
  subtitle: '共享组件 · 明暗主题与操作色',
  parameters: '模型参数',
  account: '账户登录',
  providers: 'AI 服务',
  notifications: '消息通知',
  open: '检查弹窗',
  close: '关闭弹窗',
  modal: '参数说明',
  hint: '切换外观不会清空输入，也不会触发业务请求。',
  field: '模型别名',
};

/** 通知使用正式协议；演示计时由内存控制，不挂业务调度器。 */
const INITIAL_MESSAGES: NotificationMessage[] = [
  {
    id: 'theme-warning',
    level: 'warning',
    code: 'retryable',
    message: '无法连接本地服务，当前选择已保留。',
    ttlMs: null,
    dedupeKey: 'theme-warning',
    createdAt: 2,
    action: { id: 'retry', label: '重新验证' },
  },
  {
    id: 'theme-success',
    level: 'success',
    code: 'saved',
    message: '模型设置已保存。',
    ttlMs: 3500,
    dedupeKey: 'theme-success',
    createdAt: 1,
  },
];

export function ThemeComponentsPreview({
  mode,
  accent,
  state,
}: ThemeComponentsPreviewProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  return (
    <ThemeScope
      preferences={{ mode, accent }}
      systemDark
      className="h-screen overflow-y-auto px-5 py-8 sm:px-9"
    >
      <main className="mx-auto max-w-5xl space-y-7">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {TEXT.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {TEXT.subtitle}
            </p>
          </div>
          <button
            type="button"
            className="shrink-0 rounded-lg bg-ui-action px-4 py-2 text-sm text-ui-action-foreground"
            onClick={() => setOpen(true)}
          >
            {TEXT.open}
          </button>
        </header>
        <section className="space-y-3" aria-label={TEXT.providers}>
          <h2 className="text-sm font-medium">{TEXT.providers}</h2>
          <ThemeCapabilityPreview invalid={state === 'error'} />
        </section>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section
            className="rounded-xl border border-border bg-card p-6"
            aria-label={TEXT.parameters}
          >
            <h2 className="mb-6 text-sm font-semibold">{TEXT.parameters}</h2>
            <ThemeParametersPreview />
          </section>
          <section
            className="rounded-xl border border-border bg-card p-6"
            aria-label={TEXT.account}
          >
            <h2 className="text-sm font-semibold">{TEXT.account}</h2>
            <ThemeAccountPreview state={state} />
          </section>
        </div>
        <section className="space-y-3" aria-label={TEXT.notifications}>
          <h2 className="text-sm font-medium">{TEXT.notifications}</h2>
          <div className="relative h-80 rounded-xl border border-border bg-card">
            <NotificationHost
              messages={messages}
              isInterviewBusy={state === 'processing'}
              onDismiss={id =>
                setMessages(current =>
                  current.filter(message => message.id !== id)
                )
              }
              onAction={({ messageId }) =>
                setMessages(current =>
                  current.filter(message => message.id !== messageId)
                )
              }
              onPauseAutoDismiss={() => undefined}
              onResumeAutoDismiss={() => undefined}
            />
          </div>
        </section>
      </main>
      <Modal
        isOpen={open}
        title={TEXT.modal}
        ariaLabel={TEXT.modal}
        closeLabel={TEXT.close}
        mountScope="window"
        size="compact"
        onClose={() => setOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{TEXT.hint}</p>
          <label className="block space-y-2 text-sm">
            <span>{TEXT.field}</span>
            <input
              aria-label={TEXT.field}
              defaultValue="面试常用模型"
              className="w-full rounded-lg border border-input bg-ui-surface-input px-3 py-2"
            />
          </label>
        </div>
      </Modal>
    </ThemeScope>
  );
}
