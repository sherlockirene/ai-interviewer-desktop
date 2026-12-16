// Reusable switch row for settings behavior toggles.

type BehaviorSwitchGroupProps = {
  label: string;
  checked: boolean;
  className: string;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  tooltip?: string;
} & Record<`data-${string}`, string | boolean | undefined>;

export const BehaviorSwitchGroup = ({
  label,
  checked,
  className,
  onChange,
  disabled = false,
  tooltip,
  ...dataAttrs
}: BehaviorSwitchGroupProps) => {
  return (
    <label className={className} {...dataAttrs}>
      <span
        className="select-text text-xs font-medium text-muted-foreground"
        title={tooltip}
      >
        {label}
      </span>
      <span className="relative inline-flex items-center">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={event => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)] peer-disabled:opacity-40" />
        <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
      </span>
    </label>
  );
};
