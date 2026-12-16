// 中文：整页原型共用的紧凑设置行，只更新预览内存。
import { SettingsNumberInput } from '../sections/behavior/ui/SettingsNumberInput';
import {
  type PreviewSetting,
  PREVIEW_TEXT as TEXT,
} from './settingsWorkspacePreviewData';

/** 中文：行控件展示参数，不接收正式业务 Store 或密钥。 */
interface SettingsWorkspacePreviewRowProps {
  /** 中文：名称、控件类型和可选值。 */
  setting: PreviewSetting;
  /** 中文：预览中的当前值。 */
  value: string | boolean | number;
  /** 中文：搜索定位后是否突出该行。 */
  highlighted: boolean;
  /** 中文：仅提交至原型内存的修改回调。 */
  onChange: (value: string | boolean | number) => void;
}

export const SettingsWorkspacePreviewRow = ({
  setting,
  value,
  highlighted,
  onChange,
}: SettingsWorkspacePreviewRowProps) => (
  <div
    className="sw-row"
    data-testid={`setting-${setting.id}`}
    data-highlighted={highlighted}
  >
    <div className="sw-row-copy">
      <label htmlFor={`sw-${setting.id}`}>{setting.label}</label>
      {setting.help ? <p>{setting.help}</p> : null}
    </div>
    {setting.kind === 'switch' ? (
      <label className="sw-switch">
        <input
          id={`sw-${setting.id}`}
          type="checkbox"
          role="switch"
          aria-checked={Boolean(value)}
          aria-label={setting.label}
          checked={Boolean(value)}
          onChange={event => onChange(event.target.checked)}
        />
        <span aria-hidden="true">
          <i />
        </span>
      </label>
    ) : null}
    {setting.kind === 'select' ? (
      <select
        id={`sw-${setting.id}`}
        aria-label={setting.label}
        className="sw-select"
        value={String(value)}
        onChange={event => onChange(event.target.value)}
      >
        {setting.options?.map(option => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    ) : null}
    {setting.kind === 'number' ? (
      <fieldset className="sw-number-field" aria-label={setting.label}>
        <button
          type="button"
          aria-label={`${TEXT.decrease}${setting.label}`}
          disabled={Number(value) <= (setting.min ?? 1)}
          onClick={() =>
            onChange(Math.max(setting.min ?? 1, Number(value) - 1))
          }
        >
          <span aria-hidden="true">−</span>
        </button>
        <SettingsNumberInput
          className="sw-number-input"
          aria-label={setting.label}
          min={setting.min ?? 1}
          step={1}
          value={Number(value)}
          onValueChange={next => {
            if (Number.isInteger(next)) onChange(next);
          }}
        />
        <button
          type="button"
          aria-label={`${TEXT.increase}${setting.label}`}
          onClick={() => onChange(Number(value) + 1)}
        >
          <span aria-hidden="true">+</span>
        </button>
        <span className="sw-number-unit">{setting.unit}</span>
      </fieldset>
    ) : null}
    {setting.kind === 'range' ? (
      <div className="sw-range-field">
        <input
          id={`sw-${setting.id}`}
          type="range"
          min={20}
          max={100}
          step={5}
          aria-label={setting.label}
          value={Number(value)}
          onChange={event => onChange(Number(event.target.value))}
        />
        <output htmlFor={`sw-${setting.id}`}>{value}%</output>
      </div>
    ) : null}
    {setting.kind === 'value' ? (
      <span
        id={`sw-${setting.id}`}
        className="sw-value"
        aria-label={setting.label}
      >
        {String(value)}
      </span>
    ) : null}
    {setting.kind === 'shortcut' ? (
      <kbd className="sw-key">{String(value)}</kbd>
    ) : null}
  </div>
);
