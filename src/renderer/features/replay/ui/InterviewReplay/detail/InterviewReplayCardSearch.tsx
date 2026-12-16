// InterviewReplayCardSearch renders the card query input.
import { memo } from 'react';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export interface InterviewReplayCardSearchProps {
  /** 中文：当前卡片筛选关键字。 */
  query: string;
  /** 中文：搜索框无障碍标签。 */
  label: string;
  /** 中文：搜索框占位提示。 */
  placeholder: string;
  /** 中文：用户修改筛选关键字时的回调。 */
  onChange: (value: string) => void;
}

const InterviewReplayCardSearchComponent = ({
  query,
  label,
  placeholder,
  onChange,
}: InterviewReplayCardSearchProps) => {
  return (
    <div className="px-0.5">
      <label className="sr-only" htmlFor="replay-card-search">
        {label}
      </label>
      <input
        id="replay-card-search"
        value={query}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        className={[
          'ui-field replay-toolbar-search-input w-full rounded-lg bg-[var(--ui-surface-input)] px-2.5 py-1.5 text-sm',
          '[--ui-input-border:var(--ui-border)] [--ui-input-border-hover:var(--ui-border)]',
          UI_SURFACE.textPrimary,
        ].join(' ')}
      />
    </div>
  );
};

/** 中文：QA 流式更新不改变搜索输入，跳过无关父级重渲染。 */
export const InterviewReplayCardSearch = memo(
  InterviewReplayCardSearchComponent
);
