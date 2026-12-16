// 中文：设置数字输入共用草稿校验和原生步进，不负责保存配置。
import { Minus, Plus } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface SettingsNumberInputProps {
  /** 中文：沿用调用方的参数名称及实际范围、步长和保存动作。 */
  ariaLabel?: string;
  /** 中文：兼容已有调用点的无障碍参数名，不新增保存分支。 */
  'aria-label'?: string;
  /** 中文：调用方布局样式，内部输入保持紧凑。 */
  className: string;
  /** 中文：真实最小值，未提供时不虚构下限。 */
  min?: number;
  /** 中文：真实最大值，未提供时不虚构上限。 */
  max?: number;
  /** 中文：将数值输入框收窄至指定数字位宽。 */
  inputWidth?: 'two-digits';
  /** 中文：原生步进与合法草稿共用的精度。 */
  step?: number;
  /** 中文：设置页投影的当前生效值。 */
  value: number;
  /** 中文：将合法值交回原有唯一设置动作。 */
  onValueChange: (value: number) => void;
}

const toDraft = (/** 中文：当前合法值。 */ value: number): string => `${value}`;

export const SettingsNumberInput = ({
  ariaLabel,
  'aria-label': ariaLabelAttr,
  className,
  min,
  max,
  inputWidth,
  step,
  value,
  onValueChange,
}: SettingsNumberInputProps) => {
  const resolvedAriaLabel = ariaLabel ?? ariaLabelAttr;
  const { t } = useTranslation('settings');
  const [draft, setDraft] = useState(toDraft(value));
  const [focused, setFocused] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  useEffect(() => {
    if (!focused) {
      setDraft(toDraft(value));
    }
  }, [value, focused]);

  const numericDraft = useMemo(() => Number(draft), [draft]);
  const rangeKey =
    min !== undefined && max !== undefined
      ? 'invalidRange'
      : min !== undefined
        ? 'invalidMin'
        : max !== undefined
          ? 'invalidMax'
          : 'invalidStep';
  const rangeText = t(`numericControls.${rangeKey}`, {
    min,
    max,
    step: step ?? 1,
  });
  // 中文：由原生 number 按 min/step 对齐小数档位，避免浮点累加误差。
  const move = (/** 中文：减少或增加一个合法档位。 */ direction: -1 | 1) => {
    const input = inputRef.current;
    if (!input) return;
    if (!input.validity.valid || !input.value) input.value = toDraft(value);
    if (direction === 1) input.stepUp();
    else input.stepDown();
    const next = input.valueAsNumber;
    if (!input.validity.valid || !Number.isFinite(next)) return;
    setDraft(input.value);
    setInvalid(false);
    if (next !== value) onValueChange(next);
  };

  return (
    <span className="settings-number-control" data-input-width={inputWidth}>
      <span
        className="settings-number-stepper ui-field-shell"
        data-invalid={invalid}
      >
        <button
          type="button"
          aria-label={`${resolvedAriaLabel ?? ''} −`}
          disabled={min !== undefined && value <= min}
          onMouseDown={event => event.preventDefault()}
          onClick={() => move(-1)}
        >
          <Minus size={12} />
        </button>
        <input
          ref={inputRef}
          aria-label={resolvedAriaLabel}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          className={`${className} settings-number-input`}
          type="number"
          min={min}
          max={max}
          step={step}
          value={draft}
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={event => {
            setFocused(false);
            if (
              draft !== '' &&
              event.currentTarget.validity.valid &&
              Number.isFinite(numericDraft)
            ) {
              if (numericDraft !== value) onValueChange(numericDraft);
              return;
            }
            setDraft(toDraft(value));
            setInvalid(false);
          }}
          onChange={event => {
            const nextDraft = event.target.value;
            setDraft(nextDraft);
            const parsed = Number(nextDraft);
            const valid =
              nextDraft !== '' &&
              Number.isFinite(parsed) &&
              event.target.validity.valid;
            setInvalid(!valid);
            if (!valid) return;
            onValueChange(parsed);
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.currentTarget.blur();
            }
          }}
        />
        <button
          type="button"
          aria-label={`${resolvedAriaLabel ?? ''} +`}
          disabled={max !== undefined && value >= max}
          onMouseDown={event => event.preventDefault()}
          onClick={() => move(1)}
        >
          <Plus size={12} />
        </button>
      </span>
      {invalid ? (
        <output id={errorId} className="settings-number-error">
          {rangeText}
        </output>
      ) : null}
    </span>
  );
};
