import { FileText, Layers, Mic, Scan, Volume2 } from 'lucide-react';
// 中文：AI 服务的能力域分页与卡片布局，独立于凭据管理和业务选择。
import { useEffect, useState } from 'react';
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';
import type { DomainSection } from './SettingsProviderDomainSections';
import './SettingsProviderDomainWorkspace.css';

/** 中文：能力图标仅用于导航展示，不参与能力选择或请求路由。 */
const DOMAIN_ICONS = { text: FileText, stt: Mic, embedding: Layers, ocr: Scan, tts: Volume2 };

/** 中文：分页只消费已组装的展示内容，通知目标也仅用于定位。 */
interface SettingsProviderDomainWorkspaceProps {
  /** 中文：现有卡片与模型参数，包含其原有设置回调。 */
  sections: DomainSection[];
  /** 中文：识别过程中暂停切换服务的既有提示。 */
  sttSwitchLocked: boolean;
  /** 中文：本地化锁定说明。 */
  sttSwitchLockedHint: string;
  /** 中文：消息中心要求展示的能力域，不改变绑定。 */
  navigationTarget?: SettingsNavigationTarget | null;
}

export function SettingsProviderDomainWorkspace({
  sections,
  sttSwitchLocked,
  sttSwitchLockedHint,
  navigationTarget,
}: SettingsProviderDomainWorkspaceProps) {
  const [activeDomain, setActiveDomain] = useState<DomainSection['id']>('text');
  const requestedDomain =
    navigationTarget?.domain === 'ai' ? 'text' : navigationTarget?.domain;
  const targetDomain = sections.find(section => section.id === requestedDomain)?.id;
  const visibleDomain = targetDomain ?? activeDomain;
  useEffect(() => {
    if (targetDomain) setActiveDomain(targetDomain);
  }, [targetDomain]);

  return (
    <div className="settings-service-workspace">
      <div className="settings-service-tabs" role="tablist">
        {sections.map(section => {
          const Icon = DOMAIN_ICONS[section.id];
          return (
            <button
              type="button"
              role="tab"
              key={section.id}
              id={`settings-service-tab-${section.id}`}
              data-testid={`settings-provider-tab-${section.id}`}
              aria-selected={visibleDomain === section.id}
              aria-controls={`settings-service-panel-${section.id}`}
              onClick={() => setActiveDomain(section.id)}
            >
              <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
              <span className="settings-service-tab-label">
                {section.title}
              </span>
            </button>
          );
        })}
      </div>
      {sections.map(section => {
        const cards = section.renderProviders();
        return (
          <div
            key={section.id}
            id={`settings-service-panel-${section.id}`}
            role="tabpanel"
            aria-labelledby={`settings-service-tab-${section.id}`}
            hidden={visibleDomain !== section.id}
            className="settings-service-panel space-y-3"
            data-testid={`settings-${section.id === 'text' ? 'llm' : section.id}-section`}
          >
            {section.id === 'stt' && sttSwitchLocked ? (
              <p className="select-text text-xs text-[color:var(--ui-status-warning)]">
                {sttSwitchLockedHint}
              </p>
            ) : null}
            {cards?.length ? (
              <div
                className="settings-service-cards"
                data-testid={`settings-${section.id}-cards`}
              >
                {cards}
              </div>
            ) : (
              <div
                data-testid={`settings-${section.id}-cards`}
                className="rounded-lg bg-[var(--ui-surface-raised)] px-4 py-5 text-xs text-muted-foreground"
              >
                {section.empty}
              </div>
            )}
            {section.modelSettings}
            {section.notice}
          </div>
        );
      })}
    </div>
  );
}
