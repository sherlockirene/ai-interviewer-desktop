import type React from 'react';

export interface ColumnDef<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  getRowKey?: (item: T) => string;
  className?: string;
}

const getDefaultRowKey = (item: object): string => {
  const record = item as Record<string, unknown>;
  const candidate =
    record.id ?? record.key ?? record.uuid ?? record.name ?? record.title;
  return typeof candidate === 'string' || typeof candidate === 'number'
    ? String(candidate)
    : JSON.stringify(item);
};

const getCellValue = (item: object, key: string): unknown => {
  return (item as Record<string, unknown>)[key];
};

/** 将任意结构化单元格值转为可读文本，禁止对象隐式转成 [object Object]。 */
const formatCellValue = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value
      .map(item => formatCellValue(item))
      .filter(Boolean)
      .join('、');
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => `${key}: ${formatCellValue(item)}`)
      .join('\n');
  }
  return '';
};

export function DataTable<T extends object>({
  data,
  columns,
  getRowKey,
  className,
}: DataTableProps<T>): React.ReactElement | null {
  if (data.length === 0) {
    return null;
  }

  return (
    <div
      data-data-table-container
      className="w-full max-w-full overflow-x-auto custom-scrollbar minimal"
    >
      <table
        className={`min-w-full table-fixed text-sm ${className || ''}`}
        data-data-table
      >
        <thead className="bg-[var(--ui-surface-card)]">
          <tr>
            {columns.map(col => (
              <th
                key={col.key}
                className="px-3 py-2 text-left text-[var(--ui-text-secondary)] font-medium text-xs uppercase tracking-wider break-words"
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--ui-border)]">
          {data.map(item => (
            <tr
              key={getRowKey?.(item) ?? getDefaultRowKey(item)}
              className="transition-colors hover:bg-[var(--ui-neutral-hover)]"
            >
              {columns.map(col => (
                <td
                  key={col.key}
                  className="px-3 py-2 align-top text-[var(--ui-text-primary)] break-words whitespace-pre-wrap"
                >
                  {col.render
                    ? col.render(item)
                    : formatCellValue(getCellValue(item, col.key))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
