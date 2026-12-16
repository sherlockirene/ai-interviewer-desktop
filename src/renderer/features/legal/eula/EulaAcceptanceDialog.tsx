import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Modal } from 'renderer/shared/ui/Modal/Modal';
import { Markdown } from 'renderer/shared/ui/primitives/Markdown';
import EULA_CONTENT from '../../../../../EULA.md?raw';
import { EULA_VERSION } from './eulaAcceptance';

/** 中文：许可弹窗只呈现协议和用户选择，不直接修改设置或应用运行状态。 */
export interface EulaAcceptanceDialogProps {
  /** 中文：用户勾选并确认协议后通知门禁记录版本。 */
  onAccept: () => void;
  /** 中文：拒绝协议时通知宿主关闭应用。 */
  onDecline: () => void;
}

export function EulaAcceptanceDialog({
  onAccept,
  onDecline,
}: EulaAcceptanceDialogProps) {
  const { t } = useTranslation('common');
  const [hasAccepted, setHasAccepted] = useState(false);

  return (
    <Modal
      isOpen
      title={t('eulaConsent.title')}
      ariaLabel={t('eulaConsent.dialogLabel')}
      closeLabel={t('eulaConsent.dialogLabel')}
      onClose={() => undefined}
      size="default"
      showHeader={false}
      disableEscapeClose
      testId="eula-acceptance-dialog"
    >
      <div className="flex max-h-[calc(85vh-2.5rem)] min-h-[min(72vh,32rem)] flex-col gap-4">
        <header className="shrink-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--ui-accent)]">
            {t('eulaConsent.eyebrow', { version: EULA_VERSION })}
          </p>
          <h1 className="mt-2 text-lg font-semibold text-foreground">
            {t('eulaConsent.title')}
          </h1>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {t('eulaConsent.description')}
          </p>
        </header>

        <section
          aria-label={t('eulaConsent.documentLabel')}
          className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border/70 bg-background/40 px-4 py-3 custom-scrollbar minimal"
        >
          <Markdown
            content={EULA_CONTENT}
            className="text-sm leading-6"
            text={{
              codeFallbackLabel: t('eulaConsent.codeLabel'),
              copy: t('eulaConsent.copy'),
              copied: t('eulaConsent.copied'),
              copyAria: t('eulaConsent.copyCode'),
              linkPrefix: t('eulaConsent.openLink'),
            }}
          />
        </section>

        <footer className="shrink-0 space-y-4 border-t border-border/60 pt-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-5 text-foreground">
            <input
              type="checkbox"
              checked={hasAccepted}
              onChange={event => setHasAccepted(event.currentTarget.checked)}
              data-testid="eula-consent-checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--ui-accent)]"
            />
            <span>{t('eulaConsent.acceptanceLabel')}</span>
          </label>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onDecline}
              data-testid="eula-decline-button"
              className="rounded-md border border-border/70 px-4 py-2 text-sm text-muted-foreground transition hover:bg-muted/50 hover:text-foreground"
            >
              {t('eulaConsent.decline')}
            </button>
            <button
              type="button"
              onClick={onAccept}
              disabled={!hasAccepted}
              data-testid="eula-accept-button"
              className="rounded-md bg-[var(--ui-action)] px-5 py-2 text-sm font-semibold text-[var(--ui-accent-contrast)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {t('eulaConsent.acceptAndContinue')}
            </button>
          </div>
        </footer>
      </div>
    </Modal>
  );
}
