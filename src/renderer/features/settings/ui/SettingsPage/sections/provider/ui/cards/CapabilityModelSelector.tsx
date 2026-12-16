import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useSettingsFramePresentation } from 'renderer/features/settings/ui/SettingsPage/SettingsFramePresentationContext';
// Searchable model selection control shared by AI and Embedding cards.
import {
  SETTINGS_INPUT_C_XS,
  SETTINGS_SELECT_C_XS,
} from 'renderer/features/settings/ui/SettingsPage/fieldStyles';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { usePickerPresentation } from '../PickerPresentationContext';

/** 中文：能力卡片模型目录较长时才显示本地搜索框。 */
const MODEL_SEARCH_THRESHOLD = 30;

/** 中文：可搜索模型选择器所需的展示状态与唯一选择回调。 */
export interface CapabilityModelSelectorProps {
  /** 中文：模型字段标题。 */
  label: string;
  /** 中文：未选择模型时显示的占位文案。 */
  placeholder: string;
  /** 中文：模型数量达到阈值时显示的搜索框提示。 */
  searchPlaceholder: string;
  /** 中文：搜索没有匹配项时显示的提示。 */
  noResults: string;
  /** 中文：标记当前已绑定模型的辅助文案。 */
  selectedLabel: string;
  /** 中文：当前能力来源下可供选择的模型目录。 */
  modelOptions: string[];
  /** 中文：可选的展示名称映射；筛选和提交仍基于模型 ID。 */
  modelDisplayNames?: Readonly<Record<string, string>>;
  /** 中文：设置真相源中当前已选的模型 ID。 */
  selectedModel: string;
  /** 中文：当前已保存但不在可用目录中的模型仅用于展示，不允许再次选择。 */
  selectedModelUnavailable?: boolean;
  /** 中文：用户明确选择模型后写回设置真相源的回调。 */
  onModelChange: (modelId: string) => void;
}

/** 中文：长目录可搜索，过滤仅影响显示，不改变设置中的模型绑定。 */
export const CapabilityModelSelector = (
  props: CapabilityModelSelectorProps
) => {
  const [localOpen, setLocalOpen] = useState(false);
  const framePresentation = useSettingsFramePresentation();
  const isOpen = framePresentation?.modelPickerOpen ?? localOpen;
  const setPickerOpen = (next: boolean) => {
    if (framePresentation?.modelPickerOpen !== undefined) return;
    setLocalOpen(next);
  };
  const [query, setQuery] = useState('');
  const pickerPresentation = usePickerPresentation();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const normalizedQuery = query.trim().toLowerCase();
  const getModelLabel = (modelId: string) =>
    props.modelDisplayNames?.[modelId] ?? modelId;
  const filteredModels = props.modelOptions.filter(
    model =>
      model.toLowerCase().includes(normalizedQuery) ||
      getModelLabel(model).toLowerCase().includes(normalizedQuery)
  );
  const hasSelectedModelInResults = filteredModels.includes(
    props.selectedModel
  );
  const showSearch = props.modelOptions.length >= MODEL_SEARCH_THRESHOLD;
  const selectedModelLabel = props.selectedModel
    ? `${getModelLabel(props.selectedModel)} (${props.selectedLabel})`
    : '';
  const hasSearchResults = filteredModels.length > 0;

  useEffect(() => {
    if (isOpen) {
      searchRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (framePresentation?.modelPickerOpen === undefined) {
      setLocalOpen(false);
    }
    setQuery('');
  }, [props.modelOptions, framePresentation?.modelPickerOpen]);

  const closePicker = () => {
    setPickerOpen(false);
    setQuery('');
  };

  const selectModel = (model: string) => {
    props.onModelChange(model);
    closePicker();
    triggerRef.current?.focus();
  };

  const handleOptionListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePicker();
      triggerRef.current?.focus();
      return;
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }

    event.preventDefault();
    const options = Array.from(
      listboxRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="option"]:not(:disabled)'
      ) ?? []
    );
    if (options.length === 0) {
      return;
    }
    const activeIndex = options.indexOf(
      document.activeElement as HTMLButtonElement
    );
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      activeIndex < 0
        ? direction > 0
          ? 0
          : options.length - 1
        : (activeIndex + direction + options.length) % options.length;
    options[nextIndex]?.focus();
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePicker();
      triggerRef.current?.focus();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      listboxRef.current
        ?.querySelector<HTMLButtonElement>('[role="option"]:not(:disabled)')
        ?.focus();
    }
  };

  if (showSearch || pickerPresentation === 'visible-options') {
    const hasPinnedSelection =
      Boolean(props.selectedModel) && !hasSelectedModelInResults;
    const hasVisibleOptions = hasPinnedSelection || hasSearchResults;

    return (
      <div
        ref={rootRef}
        className="relative min-w-0"
        onBlur={event => {
          if (
            !event.currentTarget.contains(event.relatedTarget as Node | null)
          ) {
            closePicker();
          }
        }}
      >
        <span className="mt-2 block text-[length:var(--ui-font-size-11px)] text-muted-foreground">
          {props.label}
        </span>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`${props.label}: ${props.selectedModel ? getModelLabel(props.selectedModel) : props.placeholder}`}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={() => setPickerOpen(!isOpen)}
          disabled={props.modelOptions.length === 0}
          data-testid="provider-model-trigger"
          className={`${SETTINGS_SELECT_C_XS} mt-1 flex items-center justify-between gap-2 text-left ${UI_SURFACE.textPrimary}`}
        >
          <span className="min-w-0 flex-1 truncate">
            {props.selectedModel
              ? getModelLabel(props.selectedModel)
              : props.placeholder}
          </span>
          <ChevronDown
            aria-hidden
            className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
        {isOpen ? (
          <div
            data-testid="provider-model-popover"
            className="absolute left-0 top-full z-50 mt-1 w-full min-w-[220px] rounded-md border border-[var(--ui-input-border)] bg-[var(--ui-surface-popover)] p-1.5 shadow-lg shadow-[var(--ui-panel-shadow)] backdrop-blur-md"
          >
            {showSearch ? (
              <input
                ref={searchRef}
                type="search"
                aria-label={props.searchPlaceholder}
                className={`${SETTINGS_INPUT_C_XS} ${UI_SURFACE.textPrimary}`}
                placeholder={props.searchPlaceholder}
                value={query}
                onChange={event => setQuery(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                data-testid="provider-model-search"
              />
            ) : null}
            {hasVisibleOptions && (
              <div
                ref={listboxRef}
                // biome-ignore lint/a11y/useSemanticElements: 原生 select 弹层无法受控展开，自定义 listbox 是本组件的目的
                role="listbox"
                aria-label={props.label}
                tabIndex={-1}
                onKeyDown={handleOptionListKeyDown}
                className="mt-1 max-h-56 overflow-y-auto"
              >
                {hasPinnedSelection ? (
                  <ModelOption
                    model={props.selectedModel}
                    label={selectedModelLabel}
                    selected
                    unavailable={Boolean(props.selectedModelUnavailable)}
                    onSelect={selectModel}
                  />
                ) : null}
                {filteredModels.map(model => (
                  <ModelOption
                    key={model}
                    model={model}
                    label={getModelLabel(model)}
                    selected={model === props.selectedModel}
                    unavailable={
                      model === props.selectedModel &&
                      Boolean(props.selectedModelUnavailable)
                    }
                    onSelect={selectModel}
                  />
                ))}
              </div>
            )}
            {!hasSearchResults ? (
              <output className="px-2 py-2 text-[length:var(--ui-font-size-11px)] text-muted-foreground">
                {props.noResults}
              </output>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <label className="mt-2 flex flex-col gap-1 text-[length:var(--ui-font-size-11px)] text-muted-foreground">
        <span className="select-text">{props.label}</span>
        <select
          className={`${SETTINGS_SELECT_C_XS} ${UI_SURFACE.textPrimary}`}
          value={props.selectedModel}
          onChange={event => {
            props.onModelChange(event.target.value);
            setQuery('');
          }}
          disabled={props.modelOptions.length === 0}
          data-testid="provider-model-select"
        >
          <option value="">{props.placeholder}</option>
          {props.selectedModel &&
          !props.modelOptions.includes(props.selectedModel) ? (
            <option
              value={props.selectedModel}
              data-current-selection="true"
              disabled={props.selectedModelUnavailable}
            >
              {selectedModelLabel}
            </option>
          ) : null}
          {props.modelOptions.map(model => (
            <option
              key={model}
              value={model}
              {...(model === props.selectedModel
                ? { 'data-current-selection': 'true' }
                : {})}
            >
              {getModelLabel(model)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
};

/** 中文：弹层中的模型项仅通过用户明确选择提交模型绑定。 */
const ModelOption = (props: {
  /** 中文：当前选项对应的 Provider 模型 ID。 */
  model: string;
  /** 中文：列表中显示的模型名称或已选提示。 */
  label: string;
  /** 中文：该模型是否与设置真相源中的选择一致。 */
  selected: boolean;
  /** 中文：该模型是否已失效，失效时仅展示而不允许选择。 */
  unavailable: boolean;
  /** 中文：用户点击可用模型后提交的新模型 ID。 */
  onSelect: (model: string) => void;
}) => (
  <button
    type="button"
    // biome-ignore lint/a11y/useSemanticElements: 自定义 listbox 中以按钮承载可点击选项
    role="option"
    aria-selected={props.selected}
    aria-disabled={props.unavailable}
    disabled={props.unavailable}
    data-provider-model-option={props.model}
    data-testid={`provider-model-option-${props.model}`}
    onClick={() => props.onSelect(props.model)}
    className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--ui-neutral-hover)] disabled:cursor-not-allowed disabled:opacity-50 ${props.selected ? 'text-foreground' : 'text-foreground/80'}`}
  >
    <span className="flex h-3 w-3 shrink-0 items-center justify-center">
      {props.selected ? <Check className="h-3 w-3 text-primary" /> : null}
    </span>
    <span className="min-w-0 flex-1 truncate">{props.label}</span>
  </button>
);
