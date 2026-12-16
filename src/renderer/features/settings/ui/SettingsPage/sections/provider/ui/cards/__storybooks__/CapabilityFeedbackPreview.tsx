// 中文：真实卡片与通知组件的隔离视觉预览，不访问业务 Store 或真实凭据。
import { useState } from 'react';
import type {
  NotificationLevel,
  NotificationMessage,
} from 'renderer/application/domain/notification/types/notificationTypes';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { NotificationHost } from 'renderer/shared/ui/NotificationHost/NotificationHost';
import { NotificationInbox } from 'renderer/shared/ui/NotificationHost/NotificationInbox';
import { inboxText } from 'renderer/shared/ui/NotificationHost/__storybooks__/notificationInboxFixtures';
import type { NotificationInboxItem } from 'renderer/shared/ui/NotificationHost/notificationInboxTypes';
import { RemoteCapabilityProviderCard } from '../RemoteCapabilityProviderCard';
import './capabilityFeedbackPreview.css';

/** 中文：预览状态；长说明只影响展示，不改变正式错误映射。 */
export interface CapabilityFeedbackPreviewProps {
  /** 中文：使用较长异常说明检验完整展示和对齐。 */
  longMessage?: boolean;
  /** 中文：初始浮动通知级别，供独立视觉验收。 */
  initialLevel?: NotificationLevel;
}

const TEXT = {
  title: 'AI 服务',
  subtitle: '能力卡片与通知视觉预览',
  domain: 'Embedding 提供方',
  demo: '隔离演示，不修改实际服务设置',
  reset: '恢复演示',
  info: '提示通知',
  success: '成功通知',
  warning: '警告通知',
  error: '错误通知',
  fatal: '严重错误通知',
  edit: '凭据编辑入口可用（演示）',
  copy: '凭据复制入口可用（演示，不读取密钥）',
  settings: '打开设置',
  short:
    '模型列表暂时无法刷新。请确认 Ollama 已启动并检查服务地址；已保留当前选择。',
  long: '模型列表暂时无法刷新。请确认 Ollama 正在运行，并检查服务地址和网络连接。当前选中的模型和凭据不会自动切换；恢复服务后，请重新验证。如果模型已移除，请在该卡片选择其他模型。',
  complete: '操作已完成，当前服务选择保持不变。',
} as const;
const LEVELS: NotificationLevel[] = [
  'info',
  'success',
  'warning',
  'error',
  'fatal',
];
const noop = () => undefined;

/** 中文：构造安全的演示通知，仅包含用户可见文字和设置导航。 */
function createMessage(
  level: NotificationLevel,
  longMessage: boolean
): NotificationMessage {
  return {
    id: `preview-${level}`,
    level,
    code: 'preview',
    dedupeKey: `preview-${level}`,
    createdAt: 1_791_273_600_000,
    ttlMs: null,
    message:
      level === 'success'
        ? TEXT.complete
        : longMessage
          ? TEXT.long
          : TEXT.short,
    action:
      level === 'success'
        ? undefined
        : { id: 'open_settings', label: TEXT.settings },
  };
}

/** 中文：预览历史投影复用同一通知内容，不接入正式通知中心。 */
function historyItem(message: NotificationMessage): NotificationInboxItem {
  return {
    id: message.id,
    level: message.level,
    title: TEXT[message.level],
    message: message.message,
    contextLabel: 'Ollama / Embedding / BYOK',
    timeLabel: '刚刚',
    read: false,
    occurrences: 1,
    action: message.action,
  };
}

export function CapabilityFeedbackPreview({
  longMessage = false,
  initialLevel,
}: CapabilityFeedbackPreviewProps) {
  const [selected, setSelected] = useState('ollama');
  const [invalid, setInvalid] = useState(true);
  const [removed, setRemoved] = useState<string[]>([]);
  const [sources, setSources] = useState<Record<string, 'byok' | 'server'>>({
    aliyun: 'byok',
    ollama: 'byok',
  });
  const [models, setModels] = useState<Record<string, string>>({
    aliyun: 'text-embedding-v4',
    ollama: 'embeddinggemma:latest',
  });
  const [feedback, setFeedback] = useState('');
  const [messages, setMessages] = useState<NotificationMessage[]>(
    initialLevel ? [createMessage(initialLevel, longMessage)] : []
  );
  const [records, setRecords] = useState<NotificationInboxItem[]>(
    messages.map(historyItem)
  );
  const emit = (level: NotificationLevel) => {
    const message = createMessage(level, longMessage);
    setMessages([message]);
    setRecords(current => [
      historyItem(message),
      ...current.filter(item => item.id !== message.id),
    ]);
  };
  return (
    <div className="capability-feedback-preview">
      <header className="feedback-preview-header">
        <div>
          <h1>{TEXT.title}</h1>
          <p>{TEXT.subtitle}</p>
        </div>
        <NotificationInbox
          items={records}
          text={inboxText}
          onMarkRead={id =>
            setRecords(current =>
              current.map(item =>
                item.id === id ? { ...item, read: true } : item
              )
            )
          }
          onMarkAllRead={() =>
            setRecords(current =>
              current.map(item => ({ ...item, read: true }))
            )
          }
          onClear={() => setRecords([])}
          onAction={(_id, action) => setFeedback(action.label)}
        />
      </header>
      <main>
        <div className="feedback-preview-heading">
          <h2>{TEXT.domain}</h2>
          <span>{TEXT.demo}</span>
        </div>
        <div className="feedback-preview-cards">
          {['aliyun', 'ollama']
            .filter(id => !removed.includes(id))
            .map(providerId => (
              <RemoteCapabilityProviderCard
                key={providerId}
                domain="embedding"
                dataAttribute={{
                  name: 'data-embedding-provider-id',
                  value: providerId,
                }}
                providerId={providerId}
                providerName={
                  providerId === 'aliyun' ? '阿里云 DashScope' : 'Ollama'
                }
                text={{
                  ...SETTINGS_PAGE_TEXT.providerSettings.available,
                  invalidReasons: {
                    ...SETTINGS_PAGE_TEXT.providerSettings.available
                      .invalidReasons,
                    catalog_empty: longMessage ? TEXT.long : TEXT.short,
                  },
                }}
                isSelected={selected === providerId}
                source={sources[providerId]}
                sourceCapabilities={{
                  byok: true,
                  server: providerId === 'aliyun',
                }}
                modelOptions={
                  providerId === 'aliyun'
                    ? ['text-embedding-v4', 'text-embedding-v3']
                    : ['embeddinggemma:latest', 'nomic-embed-text:latest']
                }
                selectedModel={models[providerId]}
                selectedByokKeyId={`demo-${providerId}`}
                selectedByokSecretsProfileId="story-only"
                byokKeySummaries={[
                  {
                    credentialId: `demo-${providerId}`,
                    label:
                      providerId === 'aliyun' ? '个人工作空间' : '本机服务',
                    displayMask: '****演示',
                    createdAt: 1,
                    updatedAt: 1,
                    lastVerifiedAt: 1,
                  },
                ]}
                lastValidatedAt={1_791_273_600_000}
                errorCode={null}
                health={
                  providerId === 'ollama' && invalid
                    ? {
                        status: 'invalid',
                        code: 'catalog_empty',
                        source: 'byok',
                        canRevalidate: true,
                        canDelete: true,
                      }
                    : {
                        status: 'valid',
                        code: null,
                        source: sources[providerId],
                        canRevalidate: false,
                        canDelete: true,
                      }
                }
                availableCardBase=""
                availableCardSelected=""
                onSourceChange={(id, source) =>
                  setSources(current => ({ ...current, [id]: source }))
                }
                onModelChange={(id, model) =>
                  setModels(current => ({ ...current, [id]: model }))
                }
                onByokKeySelect={noop}
                onByokKeyCopy={() => setFeedback(TEXT.copy)}
                onByokKeyDelete={() => setFeedback(TEXT.edit)}
                onCredentialEdit={async () => {
                  setFeedback(TEXT.edit);
                  return true;
                }}
                onSelect={setSelected}
                onRemove={id => setRemoved(current => [...current, id])}
                onRevalidate={() => {
                  setInvalid(false);
                  emit('success');
                }}
              />
            ))}
        </div>
        <div className="feedback-preview-tools">
          {LEVELS.map(level => (
            <button key={level} type="button" onClick={() => emit(level)}>
              {TEXT[level]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setInvalid(true);
              setSelected('ollama');
              setRemoved([]);
              setMessages([]);
              setRecords([]);
              setFeedback('');
            }}
          >
            {TEXT.reset}
          </button>
        </div>
        {feedback ? (
          <output className="feedback-preview-output">{feedback}</output>
        ) : null}
      </main>
      <NotificationHost
        messages={messages}
        isInterviewBusy={false}
        onDismiss={id =>
          setMessages(current => current.filter(item => item.id !== id))
        }
        onAction={() => setFeedback(TEXT.settings)}
        onPauseAutoDismiss={noop}
        onResumeAutoDismiss={noop}
      />
    </div>
  );
}
