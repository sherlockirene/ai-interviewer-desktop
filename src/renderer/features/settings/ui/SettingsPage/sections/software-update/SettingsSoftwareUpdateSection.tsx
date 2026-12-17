// 中文：设置页展示版本并提供可切换的更新下载来源。
import { ArrowRight, ArrowUpCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { UpdateSource } from 'shared/update/types';

export type UpdateDownloadSource = UpdateSource;

export type SoftwareUpdatePresentationStatus =
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'failed';

export interface SettingsSoftwareUpdateSectionProps {
  version: string;
  status?: SoftwareUpdatePresentationStatus;
  updateVersion?: string;
  downloadPercent?: number;
  selectedSource?: UpdateDownloadSource;
  onSourceChange?: (source: UpdateDownloadSource) => void;
  onCheckForUpdates?: () => void;
  onUpdateAction?: () => void;
}

export function SettingsSoftwareUpdateSection({
  version,
  status = 'idle',
  updateVersion,
  downloadPercent = 0,
  selectedSource,
  onSourceChange,
  onCheckForUpdates = () => undefined,
  onUpdateAction = () => undefined,
}: SettingsSoftwareUpdateSectionProps) {
  const { t } = useTranslation('settings');
  const [internalSource, setInternalSource] =
    useState<UpdateDownloadSource>('github');
  const activeSource = selectedSource ?? internalSource;
  const actionText =
    status === 'checking'
      ? t('page.softwareUpdate.checkingButton')
      : status === 'failed'
        ? t('page.softwareUpdate.retryButton')
        : status === 'available'
          ? t('page.softwareUpdate.downloadButton')
          : status === 'downloading'
            ? t('page.softwareUpdate.downloadingButton', {
                percent: Math.max(
                  0,
                  Math.min(100, Math.round(downloadPercent))
                ),
              })
            : status === 'downloaded'
              ? t('page.softwareUpdate.installButton')
              : t('page.softwareUpdate.checkButton');
  const normalizedDownloadPercent = Math.max(
    0,
    Math.min(100, Math.round(downloadPercent))
  );
  const statusText =
    status === 'checking'
      ? t('page.softwareUpdate.status.checking')
      : status === 'failed'
        ? t('page.softwareUpdate.status.failed')
        : status === 'upToDate'
          ? t('page.softwareUpdate.status.upToDate', { version })
          : status === 'downloading'
            ? t('page.softwareUpdate.status.downloading', {
                version: updateVersion ?? '—',
                percent: normalizedDownloadPercent,
              })
            : status === 'downloaded'
              ? t('page.softwareUpdate.status.downloaded', {
                  version: updateVersion ?? '—',
                })
              : undefined;

  const handleSourceChange = (source: UpdateDownloadSource) => {
    if (selectedSource === undefined) {
      setInternalSource(source);
    }
    onSourceChange?.(source);
  };

  const sourceButtonClassName = (isSelected: boolean) =>
    [
      'rounded-full px-2.5 py-1.5 text-[length:var(--ui-font-size-11px)] font-medium transition',
      'disabled:cursor-not-allowed disabled:opacity-40',
      isSelected
        ? 'bg-[var(--ui-action)] text-[color:var(--ui-action-foreground)] shadow-[var(--ui-shadow-sm)] hover:bg-[var(--ui-action-hover)]'
        : 'text-[color:var(--ui-text-secondary)] hover:text-[color:var(--ui-text-primary)]',
    ].join(' ');

  return (
    <section
      className="space-y-2"
      data-testid="settings-software-update-section"
    >
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-foreground">
          {t('page.softwareUpdate.heading')}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t('page.softwareUpdate.description')}
        </p>
      </div>
      <div
        className={[
          'space-y-4 rounded-xl px-4 py-4',
          UI_SURFACE.surface1,
          UI_SURFACE.ring,
        ].join(' ')}
        data-settings-module-card="software-update"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              {t('page.softwareUpdate.currentVersion')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="select-text text-lg font-semibold leading-tight text-foreground"
                data-testid="settings-software-update-version"
              >
                v{version}
              </span>
              {status === 'available' ? (
                <>
                  <ArrowRight
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground"
                    size={15}
                  />
                  <output
                    aria-label={t('page.softwareUpdate.status.available', {
                      version: updateVersion ?? '—',
                    })}
                    className="inline-flex select-text items-center gap-1.5 text-lg font-semibold leading-tight text-[color:var(--ui-status-info)]"
                    data-testid="settings-software-update-update-version"
                  >
                    <ArrowUpCircle
                      aria-hidden="true"
                      className="shrink-0"
                      size={18}
                    />
                    v{updateVersion ?? '—'}
                  </output>
                </>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            className={[
              'rounded-md border px-3 py-1.5 text-xs font-medium transition',
              'disabled:cursor-wait disabled:opacity-50',
              UI_SURFACE.ring,
              'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[color:var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[color:var(--ui-text-primary)]',
            ].join(' ')}
            data-testid="settings-software-update-check"
            disabled={status === 'checking' || status === 'downloading'}
            onClick={
              status === 'available' || status === 'downloaded'
                ? onUpdateAction
                : onCheckForUpdates
            }
          >
            {actionText}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div className="min-w-0 space-y-1">
            <span className="block text-xs font-medium text-foreground">
              {t('page.softwareUpdate.sourceLabel')}
            </span>
            <p
              className="text-xs text-muted-foreground"
              data-testid="settings-software-update-source-policy"
            >
              {t('page.softwareUpdate.sourceDescription')}
            </p>
          </div>
          <fieldset
            className="inline-flex shrink-0 items-center rounded-full border border-border/60 bg-[var(--ui-surface-raised)] p-0.5"
            data-testid="settings-software-update-source-selector"
          >
            <legend className="sr-only">
              {t('page.softwareUpdate.sourceLabel')}
            </legend>
            <button
              type="button"
              aria-pressed={activeSource === 'github'}
              className={sourceButtonClassName(activeSource === 'github')}
              data-testid="settings-software-update-source-github"
              disabled={
                status === 'checking' ||
                status === 'downloading' ||
                status === 'downloaded'
              }
              onClick={() => handleSourceChange('github')}
            >
              {t('page.softwareUpdate.githubSource')}
            </button>
            <button
              type="button"
              aria-pressed={activeSource === 'oss'}
              className={sourceButtonClassName(activeSource === 'oss')}
              data-testid="settings-software-update-source-oss"
              disabled={
                status === 'checking' ||
                status === 'downloading' ||
                status === 'downloaded'
              }
              onClick={() => handleSourceChange('oss')}
            >
              {t('page.softwareUpdate.ossSource')}
            </button>
          </fieldset>
        </div>
        {statusText ? (
          <div
            className="space-y-2 border-t border-[var(--ui-border)] pt-3 text-xs text-muted-foreground"
            data-testid="settings-software-update-status-region"
          >
            <output data-testid="settings-software-update-status">
              {statusText}
            </output>
            {status === 'downloading' ? (
              <div
                aria-label={t('page.softwareUpdate.status.downloadProgress')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={normalizedDownloadPercent}
                className="h-1.5 overflow-hidden rounded-full bg-[var(--ui-control-track)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-focus-ring)]"
                data-testid="settings-software-update-progress"
                role="progressbar"
                tabIndex={0}
              >
                <div
                  className="h-full rounded-full bg-[var(--ui-action)] transition-[width] duration-300"
                  style={{ width: `${normalizedDownloadPercent}%` }}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
