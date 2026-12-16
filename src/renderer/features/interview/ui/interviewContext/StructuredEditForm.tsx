import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { StructuredFieldDraftRow } from './useStructuredEditState';

type GroupedDraftRow = {
  key: string;
  title: string;
  rows: StructuredFieldDraftRow[];
};

type DisplayConfig = {
  fieldDefinitions: Array<{ key: string; group?: string }>;
  groups: Array<{ key: string; label: string }>;
  groupPriority: string[];
};

type StructuredEditFormProps = {
  draftRows: StructuredFieldDraftRow[];
  setDraftRows: React.Dispatch<React.SetStateAction<StructuredFieldDraftRow[]>>;
  jsonFieldErrors: Record<string, string>;
  setJsonFieldErrors: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  displayConfig: DisplayConfig;
  entity: 'resume' | 'job';
  accentColorClass: string;
  emptyMessage: string;
};

const useGroupedDraftRows = (
  draftRows: StructuredFieldDraftRow[],
  displayConfig: DisplayConfig
): GroupedDraftRow[] => {
  const { t } = useTranslation('interview');
  return useMemo(() => {
    const fieldGroupMap = new Map(
      displayConfig.fieldDefinitions.map(definition => [
        definition.key,
        definition.group ?? 'other',
      ])
    );
    const groupLabelMap = new Map(
      displayConfig.groups.map(group => [group.key, group.label])
    );
    const grouped = new Map<string, StructuredFieldDraftRow[]>();
    for (const row of draftRows) {
      const groupKey = fieldGroupMap.get(row.key) ?? 'other';
      const existing = grouped.get(groupKey) ?? [];
      existing.push(row);
      grouped.set(groupKey, existing);
    }

    const sortedGroupKeys = Array.from(grouped.keys()).sort((left, right) => {
      const leftIndex = displayConfig.groupPriority.indexOf(left);
      const rightIndex = displayConfig.groupPriority.indexOf(right);
      if (leftIndex === -1 && rightIndex === -1) return 0;
      if (leftIndex === -1) return 1;
      if (rightIndex === -1) return -1;
      return leftIndex - rightIndex;
    });

    return sortedGroupKeys.map(groupKey => ({
      key: groupKey,
      title:
        groupLabelMap.get(groupKey) ??
        t('display.otherInfo', 'Other Information'),
      rows: grouped.get(groupKey) ?? [],
    }));
  }, [draftRows, displayConfig, t]);
};

export const StructuredEditForm = ({
  draftRows,
  setDraftRows,
  jsonFieldErrors,
  setJsonFieldErrors,
  displayConfig,
  entity,
  accentColorClass,
  emptyMessage,
}: StructuredEditFormProps) => {
  const groupedDraftRows = useGroupedDraftRows(draftRows, displayConfig);

  if (draftRows.length === 0) {
    return (
      <div
        data-structured-edit-form
        className="text-sm text-[var(--ui-text-subtle)]"
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div data-structured-edit-form className="space-y-3">
      {groupedDraftRows.map((group, groupIndex) => (
        <section
          key={group.key}
          className={[
            'space-y-3 py-3',
            groupIndex === 0 ? 'pt-0' : 'border-t border-[var(--ui-border)]',
          ].join(' ')}
        >
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${accentColorClass}`} />
            <span className="text-[var(--ui-text-subtle)] text-[length:var(--ui-font-size-11px)] font-medium tracking-wide">
              {group.title}
            </span>
          </div>
          {group.rows.map(row => {
            const index = draftRows.findIndex(item => item === row);
            const fieldId = `${entity}-${row.key}-${index}`;
            const rowKey = `${row.key}-${index}`;
            const jsonError = jsonFieldErrors[rowKey];
            return (
              <div key={rowKey} className="block space-y-1">
                <label
                  htmlFor={fieldId}
                  className="text-xs text-[var(--ui-text-subtle)]"
                >
                  {row.label}
                </label>
                {row.kind === 'list' || row.kind === 'json' ? (
                  <textarea
                    id={fieldId}
                    value={row.value}
                    rows={
                      row.kind === 'json'
                        ? Math.max(6, row.value.split('\n').length)
                        : Math.max(2, row.value.split('\n').length)
                    }
                    onChange={event => {
                      const nextValue = event.target.value;
                      setDraftRows(current =>
                        current.map((item, currentIndex) =>
                          currentIndex === index
                            ? { ...item, value: nextValue }
                            : item
                        )
                      );
                      if (row.kind === 'json') {
                        setJsonFieldErrors(current => {
                          if (!current[rowKey]) return current;
                          const { [rowKey]: _ignored, ...rest } = current;
                          return rest;
                        });
                      }
                    }}
                    className={[
                      'ui-field w-full rounded-lg bg-[var(--ui-surface-input)] px-3 py-2 text-sm text-[var(--ui-text-primary)] outline-none',
                      row.kind === 'json'
                        ? 'font-mono text-[length:var(--ui-font-size-12px)] leading-6'
                        : '',
                      jsonError ? 'text-[var(--ui-status-error)]' : '',
                    ].join(' ')}
                    data-json-field={row.kind === 'json' ? 'true' : undefined}
                    aria-invalid={Boolean(jsonError)}
                  />
                ) : (
                  <input
                    id={fieldId}
                    value={row.value}
                    onChange={event => {
                      const nextValue = event.target.value;
                      setDraftRows(current =>
                        current.map((item, currentIndex) =>
                          currentIndex === index
                            ? { ...item, value: nextValue }
                            : item
                        )
                      );
                    }}
                    className="ui-field w-full rounded-lg bg-[var(--ui-surface-input)] px-3 py-2 text-sm text-[var(--ui-text-primary)] outline-none"
                  />
                )}
                {row.kind === 'json' && jsonError ? (
                  <p className="text-xs text-[var(--ui-status-error)]">
                    {jsonError}
                  </p>
                ) : null}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
};
