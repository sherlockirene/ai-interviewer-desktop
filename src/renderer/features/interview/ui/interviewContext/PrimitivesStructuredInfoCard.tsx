import React from 'react';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import { renderDisplayField } from 'renderer/shared/ui/display/DisplayFieldRenderer';

type EmptyState = {
  title: string;
  message: string;
};

type PrimitivesStructuredInfoCardProps = {
  displayModel: DisplayModel;
  emptyState: EmptyState;
};

const STRUCTURED_INFO_TEXT = {
  detailTabsAria: '详情页签',
};

const getAccentClass = (theme: DisplayModel['theme']) => {
  if (theme === 'blue') return 'bg-[var(--ui-status-info)]';
  if (theme === 'neutral') return 'bg-[var(--ui-surface-raised)]';
  return 'bg-[var(--ui-status-success)]';
};

/**
 * Renders structured sections through the shared DisplayModel contract.
 */
export const PrimitivesStructuredInfoCard: React.FC<
  PrimitivesStructuredInfoCardProps
> = ({ displayModel, emptyState }) => {
  const [expandedListKeys, setExpandedListKeys] = React.useState<
    Record<string, boolean>
  >({});
  const [expandedPanelKeys, setExpandedPanelKeys] = React.useState<
    Record<string, boolean>
  >({});
  const [activeDetailTabKey, setActiveDetailTabKey] = React.useState(
    displayModel.layout?.detailTabs?.[0]?.key
  );

  if (displayModel.sections.length === 0) {
    return (
      <div
        className="rounded-xl p-4 bg-[var(--ui-surface-card)] ring-1 ring-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]"
        data-empty="true"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1 h-4 bg-[var(--ui-surface-raised)] rounded-full" />
          <h3 className="text-[var(--ui-text-primary)] font-medium text-sm">
            {emptyState.title}
          </h3>
        </div>
        <p className="text-[var(--ui-text-subtle)] text-sm">
          {emptyState.message}
        </p>
      </div>
    );
  }

  const accentClass = getAccentClass(displayModel.theme);
  const summarySectionKeys = new Set(displayModel.layout?.summarySectionKeys);
  const detailTabs = displayModel.layout?.detailTabs ?? [];
  const activeTab =
    detailTabs.find(tab => tab.key === activeDetailTabKey) ?? detailTabs[0];
  const activeDetailSectionKeys = new Set(activeTab?.sectionKeys);
  const primaryFieldKeys = new Set(displayModel.layout?.primaryFieldKeys);
  const visibleSections = displayModel.sections.filter(section => {
    if (detailTabs.length === 0) return true;
    return (
      summarySectionKeys.has(section.key) ||
      activeDetailSectionKeys.has(section.key)
    );
  });

  return (
    <div
      className="min-w-0 overflow-x-hidden"
      data-primitives-structured-layout
    >
      {detailTabs.length > 0 ? (
        <div
          aria-label={STRUCTURED_INFO_TEXT.detailTabsAria}
          className="mb-3 flex gap-1 overflow-x-auto"
          role="tablist"
        >
          {detailTabs.map(tab => (
            <button
              aria-selected={activeTab?.key === tab.key}
              className={
                activeTab?.key === tab.key
                  ? 'rounded-md bg-[var(--ui-surface-raised)] px-2 py-1 text-xs text-[var(--ui-text-primary)]'
                  : 'rounded-md px-2 py-1 text-xs text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)]'
              }
              key={tab.key}
              onClick={() => setActiveDetailTabKey(tab.key)}
              role="tab"
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>
      ) : null}
      {visibleSections.map((section, index) => {
        const primaryFields = section.fields.filter(field =>
          primaryFieldKeys.has(field.key)
        );
        const remainingFields = section.fields.filter(
          field => !primaryFieldKeys.has(field.key)
        );
        return (
          <section
            key={section.key}
            data-group-section
            className={[
              'min-w-0 space-y-3 py-4',
              index === 0 ? 'pt-0' : 'border-t border-[var(--ui-border)]',
            ].join(' ')}
          >
            <div className="flex items-center gap-2">
              <span
                data-group-accent
                className={`h-2 w-2 rounded-full ${accentClass}`}
              />
              <span
                data-group-title
                className="text-[var(--ui-text-subtle)] text-[length:var(--ui-font-size-11px)] font-medium tracking-wide"
              >
                {section.title}
              </span>
            </div>

            <div className="min-w-0 space-y-3" data-group-fields>
              {primaryFields.length > 0 ? (
                <div
                  className="grid min-w-0 gap-3 md:grid-cols-2"
                  data-primary-field-grid
                >
                  {primaryFields.map(field =>
                    renderDisplayField(field, section.key, {
                      expandedListKeys,
                      setExpandedListKeys,
                      expandedPanelKeys,
                      setExpandedPanelKeys,
                    })
                  )}
                </div>
              ) : null}
              {remainingFields.map(field =>
                renderDisplayField(field, section.key, {
                  expandedListKeys,
                  setExpandedListKeys,
                  expandedPanelKeys,
                  setExpandedPanelKeys,
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
