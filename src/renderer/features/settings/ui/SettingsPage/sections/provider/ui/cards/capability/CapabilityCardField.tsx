/** 中文：目录、通用选项和固定值共享字段外观，不区分 Provider 或能力域。 */
import { ChevronDown } from 'lucide-react';
import { CapabilityModelSelector } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/CapabilityModelSelector';
import { PickerPresentationProvider } from '../../PickerPresentationContext';
import { CapabilityCardAction } from './CapabilityCardAction';
import { CapabilityChoicePicker } from './CapabilityChoicePicker';
import type { CapabilityCardCopy, CardField } from './capabilityCardTypes';

export interface CapabilityCardFieldProps {
  /** 中文：纯展示的安全字段。 */
  field: CardField;
  /** 中文：可搜索目录使用的本地化文案。 */
  copy: CapabilityCardCopy;
  /** 中文：提交当前字段的新选项身份。 */
  onChange: (fieldId: string, value: string) => void;
  /** 中文：提交邻近字段动作。 */
  onAction: (actionId: string) => void;
}

export function CapabilityCardField({
  field,
  copy,
  onChange,
  onAction,
}: CapabilityCardFieldProps) {
  return (
    <div className="capability-field" data-field-id={field.id}>
      <div className="capability-field__control">
        {field.kind === 'catalog' ? (
          <div className="capability-catalog">
            <PickerPresentationProvider value="visible-options">
              <CapabilityModelSelector
                label={field.label}
                placeholder={copy.modelPlaceholder}
                searchPlaceholder={copy.searchPlaceholder}
                noResults={copy.noResults}
                selectedLabel={copy.selected}
                modelOptions={field.options}
                modelDisplayNames={field.displayNames}
                selectedModel={field.value}
                selectedModelUnavailable={field.unavailable}
                onModelChange={value => onChange(field.id, value)}
              />
            </PickerPresentationProvider>
            <ChevronDown
              className="capability-catalog__caret"
              size={14}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>
        ) : (
          <>
            <span className="capability-field__label">{field.label}</span>
            {field.kind === 'choice' ? (
              <CapabilityChoicePicker
                field={field}
                onChange={value => onChange(field.id, value)}
              />
            ) : (
              <p className="capability-field__value" title={field.value}>
                {field.value}
              </p>
            )}
          </>
        )}
      </div>
      {field.actions?.length ? (
        <div className="capability-field__actions">
          {field.actions.map(action => (
            <CapabilityCardAction
              key={action.id}
              action={action}
              compact
              onAction={onAction}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
