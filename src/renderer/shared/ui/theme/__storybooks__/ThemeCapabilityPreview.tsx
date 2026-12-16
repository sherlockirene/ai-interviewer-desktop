// 模型与凭据入口使用正式能力卡片，所有演示动作只改变内存。
import { useState } from 'react';
import { RemoteCapabilityProviderCard } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/RemoteCapabilityProviderCard';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';

/** 能力卡片的展示状态。 */
interface ThemeCapabilityPreviewProps {
  /** 初始展示失效状态，以检查选中与健康状态相互独立。 */
  invalid: boolean;
}

const TEXT = {
  unavailable: '无法连接 Ollama。请启动本地服务后重新验证；当前选择已保留。',
  edited: '已打开演示凭据，不读取真实密钥。',
};

export function ThemeCapabilityPreview({
  invalid,
}: ThemeCapabilityPreviewProps) {
  const [selected, setSelected] = useState('ollama');
  const [recovered, setRecovered] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);
  const [models, setModels] = useState<Record<string, string>>({
    ollama: 'embeddinggemma:latest',
    aliyun: 'text-embedding-v4',
  });
  const [feedback, setFeedback] = useState('');
  const unavailable = invalid && !recovered;
  return (
    <div className="space-y-3">
      <div className="grid items-stretch gap-4 md:grid-cols-2">
        {['ollama', 'aliyun']
          .filter(id => !removed.includes(id))
          .map(providerId => (
            <RemoteCapabilityProviderCard
              key={providerId}
              domain="embedding"
              providerId={providerId}
              providerName={
                providerId === 'ollama' ? 'Ollama' : '阿里云 DashScope'
              }
              dataAttribute={{
                name: 'data-embedding-provider-id',
                value: providerId,
              }}
              text={{
                ...SETTINGS_PAGE_TEXT.providerSettings.available,
                invalidReasons: {
                  ...SETTINGS_PAGE_TEXT.providerSettings.available
                    .invalidReasons,
                  service_unreachable: TEXT.unavailable,
                },
              }}
              isSelected={selected === providerId}
              source="byok"
              sourceCapabilities={{ byok: true, server: false }}
              modelOptions={
                providerId === 'ollama'
                  ? ['embeddinggemma:latest', 'nomic-embed-text:latest']
                  : ['text-embedding-v4', 'text-embedding-v3']
              }
              selectedModel={models[providerId]}
              selectedByokKeyId={`demo-${providerId}`}
              selectedByokSecretsProfileId="theme-preview"
              byokKeySummaries={[
                {
                  credentialId: `demo-${providerId}`,
                  label: providerId === 'ollama' ? '本机服务' : '个人工作空间',
                  displayMask: '****演示',
                  createdAt: 1,
                  updatedAt: 1,
                  lastVerifiedAt: 1,
                },
              ]}
              lastValidatedAt={1791273600000}
              errorCode={null}
              health={{
                status:
                  providerId === 'ollama' && unavailable ? 'invalid' : 'valid',
                code:
                  providerId === 'ollama' && unavailable
                    ? 'service_unreachable'
                    : null,
                source: 'byok',
                canRevalidate: true,
                canDelete: true,
              }}
              availableCardBase=""
              availableCardSelected=""
              onSelect={setSelected}
              onSourceChange={() => undefined}
              onModelChange={(id, value) =>
                setModels(current => ({ ...current, [id]: value }))
              }
              onByokKeySelect={() => undefined}
              onByokKeyCopy={() => setFeedback(TEXT.edited)}
              onByokKeyDelete={() =>
                setRemoved(current => [...current, providerId])
              }
              onCredentialEdit={async () => {
                setFeedback(TEXT.edited);
                return true;
              }}
              onRemove={id => setRemoved(current => [...current, id])}
              onRevalidate={() => setRecovered(true)}
            />
          ))}
      </div>
      {feedback ? (
        <output className="text-xs text-muted-foreground">{feedback}</output>
      ) : null}
    </div>
  );
}
