import { useEffect, useMemo, useState } from 'react';
import {
  type StructuredFieldEntry,
  buildStructuredFieldEntries,
  buildStructuredInfoFromEntries,
  parseStructuredFieldValue,
  serializeStructuredFieldValue,
} from 'renderer/features/interview/hooks/structuredInfoSchemaHelpers';
import { useTranslation } from 'react-i18next';

export type StructuredFieldDraftRow = {
  key: string;
  label: string;
  kind: 'text' | 'list' | 'json';
  value: string;
  known: boolean;
};

const createDraftRows = (
  entries: StructuredFieldEntry[]
): StructuredFieldDraftRow[] =>
  entries.map(entry => ({
    ...entry,
    value: serializeStructuredFieldValue(entry.value),
  }));

type UseStructuredEditStateInput = {
  entity: 'resume' | 'job';
  extractedInfo?: Record<string, unknown> | null;
  isStructuredEditing: boolean;
  onSaveStructuredEdit?: (
    extractedInfo: Record<string, unknown>
  ) => Promise<void>;
};

export const useStructuredEditState = (input: UseStructuredEditStateInput) => {
  const { entity, extractedInfo, isStructuredEditing, onSaveStructuredEdit } =
    input;
  const { t } = useTranslation('interview');

  const entries = useMemo(
    () => buildStructuredFieldEntries(entity, extractedInfo ?? undefined),
    [entity, extractedInfo]
  );

  const [draftRows, setDraftRows] = useState<StructuredFieldDraftRow[]>(() =>
    createDraftRows(entries)
  );
  const [jsonFieldErrors, setJsonFieldErrors] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    setDraftRows(createDraftRows(entries));
    setJsonFieldErrors({});
  }, [entries, isStructuredEditing]);

  const handleSave = async () => {
    if (!onSaveStructuredEdit) return;
    const nextErrors: Record<string, string> = {};
    const parsedRows = draftRows.map((row, index) => {
      try {
        return {
          key: row.key,
          label: row.label,
          kind: row.kind,
          known: row.known,
          value: parseStructuredFieldValue(row.kind, row.value),
        };
      } catch {
        if (row.kind === 'json') {
          nextErrors[`${row.key}-${index}`] = t(
            'structuredEdit.jsonInvalid',
            'Invalid JSON format'
          );
        }
        return null;
      }
    });

    if (Object.keys(nextErrors).length > 0) {
      setJsonFieldErrors(nextErrors);
      return;
    }

    setJsonFieldErrors({});
    await onSaveStructuredEdit(
      buildStructuredInfoFromEntries(
        parsedRows.filter((row): row is StructuredFieldEntry => row !== null)
      )
    );
  };

  return {
    draftRows,
    setDraftRows,
    jsonFieldErrors,
    setJsonFieldErrors,
    handleSave,
  };
};
