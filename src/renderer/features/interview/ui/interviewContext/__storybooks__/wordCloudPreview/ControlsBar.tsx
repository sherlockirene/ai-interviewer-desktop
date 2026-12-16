import type { CloudControls } from './types';

export type ControlsBarProps = {
  value: CloudControls;
  onChange: (next: CloudControls) => void;
};

const DEFAULT_CONTROLS: CloudControls = {
  spread: 46,
  lineDensity: 52,
  colorIntensity: 58,
  fontScale: 52,
};

export const ControlsBar = ({ value, onChange }: ControlsBarProps) => {
  const setField = (key: keyof CloudControls, raw: number) => {
    onChange({
      ...value,
      [key]: raw,
    });
  };

  return (
    <div className="rounded-lg border border-white/10 bg-zinc-900/45 px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex items-center gap-2">
          <span className="w-20 text-xs text-zinc-400">分布远近</span>
          <input
            type="range"
            min={0}
            max={100}
            value={value.spread}
            onChange={event => {
              setField('spread', Number(event.target.value));
            }}
            className="h-1.5 w-40 accent-cyan-300"
          />
          <span className="w-9 text-xs text-zinc-500">{value.spread}%</span>
        </label>

        <label className="flex items-center gap-2">
          <span className="w-20 text-xs text-zinc-400">连线密度</span>
          <input
            type="range"
            min={0}
            max={100}
            value={value.lineDensity}
            onChange={event => {
              setField('lineDensity', Number(event.target.value));
            }}
            className="h-1.5 w-40 accent-indigo-300"
          />
          <span className="w-9 text-xs text-zinc-500">{value.lineDensity}%</span>
        </label>

        <label className="flex items-center gap-2">
          <span className="w-20 text-xs text-zinc-400">颜色强度</span>
          <input
            type="range"
            min={0}
            max={100}
            value={value.colorIntensity}
            onChange={event => {
              setField('colorIntensity', Number(event.target.value));
            }}
            className="h-1.5 w-40 accent-fuchsia-300"
          />
          <span className="w-9 text-xs text-zinc-500">
            {value.colorIntensity}%
          </span>
        </label>

        <label className="flex items-center gap-2">
          <span className="w-20 text-xs text-zinc-400">字号缩放</span>
          <input
            type="range"
            min={0}
            max={100}
            value={value.fontScale}
            onChange={event => {
              setField('fontScale', Number(event.target.value));
            }}
            className="h-1.5 w-40 accent-emerald-300"
          />
          <span className="w-9 text-xs text-zinc-500">{value.fontScale}%</span>
        </label>

        <button
          type="button"
          onClick={() => {
            onChange(DEFAULT_CONTROLS);
          }}
          className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5"
        >
          重置默认
        </button>
      </div>
    </div>
  );
};
