/** 中文：参数共用的滑块；原生 range 负责键盘与拖动，刻度与拇指共用行程。 */
interface ParameterStepSliderProps {
  /** 中文：无障碍名称。 */
  label: string;
  /** 中文：当前离散索引。 */
  value: number;
  /** 中文：最大索引。 */
  max: number;
  /** 中文：读屏使用的实际值。 */
  valueText: string;
  /** 中文：每个节点对应的业务显示值；未提供时显示索引。 */
  getMarkLabel?: (index: number) => string;
  /** 中文：轨道下方的简短刻度文案，位置与节点共用同一坐标。 */
  getMarkCaption?: (index: number) => string;
  /** 中文：将用户选择交给既有设置动作。 */
  onChange: (index: number) => void;
}

/** 中文：统一 28px 拇指的中心行程，避免端点刻度与滑块错位。 */
const position = (/** 中文：归一化位置，取值 0 到 1。 */ fraction: number) =>
  `calc(${fraction * 100}% + ${14 - fraction * 28}px)`;

/** 中文：思考档位和 Token 档位共用同一种胶囊轨道视觉。 */
export const ParameterStepSlider = (props: ParameterStepSliderProps) => {
  const fraction = props.max === 0 ? 0 : props.value / props.max;
  // 中文：每个合法档位都对应一个节点，不抽样省略。
  const marks = Array.from({ length: props.max + 1 }, (_, index) => index);
  return (
    <div
      className="relative"
      style={{ height: props.getMarkCaption ? 52 : 28 }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0.5 h-6 overflow-hidden rounded-full"
        style={{ background: 'var(--ui-control-track)' }}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: position(fraction),
            background: 'var(--ui-action)',
          }}
        />
      </div>
      {marks.map(index => (
        <button
          key={index}
          type="button"
          aria-label={`${props.label}：${props.getMarkLabel?.(index) ?? index}`}
          title={props.getMarkLabel?.(index) ?? String(index)}
          aria-pressed={index === props.value}
          onClick={() => props.onChange(index)}
          className="parameter-step-node"
          style={{
            left: position(props.max === 0 ? 0 : index / props.max),
            // 中文：当前节点置于原生拇指下方，保留直接拖动拇指的能力。
            zIndex: index === props.value ? 0 : 2,
          }}
        >
          <span />
        </button>
      ))}
      <input
        className="parameter-step-slider"
        style={{ zIndex: 1 }}
        type="range"
        min={0}
        max={props.max}
        step={1}
        disabled={props.max === 0}
        value={props.value}
        aria-label={props.label}
        aria-valuetext={props.valueText}
        onChange={event => props.onChange(Number(event.target.value))}
      />
      {props.getMarkCaption
        ? marks.map(index => (
            <span
              key={index}
              className="absolute whitespace-nowrap text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]"
              style={{
                top: 36,
                transform: 'translateX(-50%)',
                left: position(props.max === 0 ? 0 : index / props.max),
              }}
            >
              {props.getMarkCaption?.(index)}
            </span>
          ))
        : null}
    </div>
  );
};
