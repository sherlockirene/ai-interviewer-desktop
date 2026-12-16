// Shared DisplayModel field renderer for primitives-based UI surfaces.
import type React from 'react';
import type { DisplayField } from 'renderer/domain/display/DisplayModel';
import {
  BulletList,
  ChipCloud,
  CollapsiblePanel,
  DataTable,
  Markdown,
  Text,
  Timeline,
} from 'renderer/shared/ui/primitives';
import {
  DimensionHeatmap,
  ImprovementLeverageChart,
  RadarScoreChart,
  ScoreBandChart,
  ScoreBarChart,
  SignalDistributionChart,
  WeightedContributionChart,
} from 'renderer/shared/ui/primitives/charts';

export type DisplayFieldRenderState = {
  expandedListKeys: Record<string, boolean>;
  setExpandedListKeys: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;
  expandedPanelKeys: Record<string, boolean>;
  setExpandedPanelKeys: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;
};

export type DisplayFieldRenderOptions = {
  renderTextAsMarkdown?: boolean;
  renderListItemAsMarkdown?: boolean;
  showLabel?: boolean;
  markdownText?: {
    placeholder: string;
    codeFallbackLabel: string;
    copy: string;
    copied: string;
    copyAria: string;
    linkPrefix?: string;
  };
};

/**
 * Renders one DisplayField through primitives while keeping expansion state controlled.
 */
export const renderDisplayField = (
  field: DisplayField,
  sectionKey: string,
  state: DisplayFieldRenderState,
  options: DisplayFieldRenderOptions = {}
) => {
  const key = `${sectionKey}:${field.key}`;
  const showLabel = options.showLabel ?? true;
  const maybeLabel = showLabel ? (
    <Text content={field.label} variant="caption" color="muted" />
  ) : null;

  if (field.kind === 'metricGroup') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <dl
          className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3"
          data-metric-group
        >
          {field.value.map(item => (
            <div className="min-w-0" key={item.key}>
              <dt className="truncate text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                {item.label}
              </dt>
              <dd className="truncate text-sm font-medium tabular-nums text-[var(--ui-text-primary)]">
                {item.value}
              </dd>
              {item.description ? (
                <p className="truncate text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                  {item.description}
                </p>
              ) : null}
            </div>
          ))}
        </dl>
      </div>
    );
  }

  if (field.kind === 'radar') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <RadarScoreChart
          ariaLabel={field.ariaLabel}
          height={field.height}
          items={field.value}
        />
      </div>
    );
  }

  if (field.kind === 'bar') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <ScoreBarChart
          ariaLabel={field.ariaLabel}
          height={field.height}
          items={field.value}
        />
      </div>
    );
  }

  if (field.kind === 'band') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <ScoreBandChart
          ariaLabel={field.ariaLabel}
          bands={field.bands}
          height={field.height}
          value={field.value}
        />
      </div>
    );
  }

  if (field.kind === 'stackedBar') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <WeightedContributionChart
          ariaLabel={field.ariaLabel}
          height={field.height}
          items={field.value}
        />
      </div>
    );
  }

  if (field.kind === 'scatter') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <ImprovementLeverageChart
          ariaLabel={field.ariaLabel}
          height={field.height}
          items={field.value}
        />
      </div>
    );
  }

  if (field.kind === 'heatmap') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <DimensionHeatmap
          ariaLabel={field.ariaLabel}
          cells={field.value}
          columns={field.columns}
          height={field.height}
          rows={field.rows}
        />
      </div>
    );
  }

  if (field.kind === 'distribution') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <SignalDistributionChart
          ariaLabel={field.ariaLabel}
          height={field.height}
          items={field.value}
        />
      </div>
    );
  }

  if (field.kind === 'progress') {
    const safeValue = Math.min(Math.max(field.value, 0), field.max);
    const progress = field.max > 0 ? (safeValue / field.max) * 100 : 0;
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <div
          aria-label={field.ariaLabel}
          aria-valuemax={field.max}
          aria-valuemin={0}
          aria-valuenow={safeValue}
          className="h-1.5 overflow-hidden rounded-full bg-[var(--ui-surface-raised)]"
          role="progressbar"
          tabIndex={0}
        >
          <div
            className="h-full rounded-full bg-[var(--ui-status-info)] transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
        <Text
          content={`${safeValue}/${field.max}`}
          variant="caption"
          color="muted"
        />
      </div>
    );
  }

  if (field.kind === 'callout') {
    const toneClass = {
      danger:
        'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]',
      info: 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]',
      success:
        'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]',
      warning:
        'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]',
    }[field.tone];
    return (
      <div
        className={`min-w-0 rounded-md border px-2.5 py-2 text-sm ${toneClass}`}
        key={key}
      >
        <p className="text-[length:var(--ui-font-size-11px)] font-medium opacity-70">{field.label}</p>
        <p className="mt-0.5 break-words">{field.value}</p>
      </div>
    );
  }

  if (field.kind === 'chips') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <div data-chips-layout>
          <ChipCloud items={field.value} colorScheme={field.colorScheme} />
        </div>
      </div>
    );
  }

  if (field.kind === 'collapsible') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <div data-collapsible-layout>
          <CollapsiblePanel
            title={field.label}
            isOpen={Boolean(state.expandedPanelKeys[key])}
            onToggle={() => {
              state.setExpandedPanelKeys(current => ({
                ...current,
                [key]: !current[key],
              }));
            }}
          >
            <BulletList
              items={field.value}
              renderItem={
                options.renderListItemAsMarkdown && options.markdownText
                  ? item => (
                      <Markdown
                        content={item}
                        text={options.markdownText}
                        compact={true}
                      />
                    )
                  : undefined
              }
            />
          </CollapsiblePanel>
          {!state.expandedPanelKeys[key] && (
            <Text content="Click to expand" variant="caption" color="muted" />
          )}
        </div>
      </div>
    );
  }

  if (field.kind === 'list') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <div data-list-layout>
          <BulletList
            items={field.value}
            maxVisible={field.collapsibleThreshold}
            expanded={Boolean(state.expandedListKeys[key])}
            onExpandChange={expanded => {
              state.setExpandedListKeys(current => ({
                ...current,
                [key]: expanded,
              }));
            }}
            renderItem={
              options.renderListItemAsMarkdown && options.markdownText
                ? item => (
                    <Markdown
                      content={item}
                      text={options.markdownText}
                      compact={true}
                    />
                  )
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  if (field.kind === 'timeline') {
    return (
      <div key={key} className="min-w-0">
        {/* Timeline label is shown by CollapsiblePanel, hide field label to avoid duplication */}
        <Timeline items={field.value} format={field.format} />
      </div>
    );
  }

  if (field.kind === 'table') {
    return (
      <div key={key} className="min-w-0 space-y-2">
        {maybeLabel}
        <DataTable data={field.value} columns={field.columns} />
      </div>
    );
  }

  if (field.kind === 'text') {
    const variant = field.textVariant === 'subtitle' ? 'subtitle' : 'body';
    if (options.renderTextAsMarkdown && options.markdownText) {
      return (
        <div key={key} className="min-w-0 space-y-1">
          {maybeLabel}
          <Markdown
            content={field.value}
            text={options.markdownText}
            compact={true}
            className="break-words whitespace-pre-wrap"
          />
        </div>
      );
    }

    return (
      <div key={key} className="min-w-0 space-y-1">
        {maybeLabel}
        <Text
          content={field.value}
          variant={variant}
          color="secondary"
          className="break-words whitespace-pre-wrap"
        />
      </div>
    );
  }

  return null;
};
