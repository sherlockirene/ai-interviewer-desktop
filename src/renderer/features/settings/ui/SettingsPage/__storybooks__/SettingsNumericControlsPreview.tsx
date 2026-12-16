// 中文：数值控件视觉样例，复用正式控件；所有修改仅进入演示内存。
import { type CSSProperties, useState } from 'react';
import { BehaviorSwitchGroup } from '../sections/behavior/ui/BehaviorSwitchGroup';
import { SettingsNumberInput } from '../sections/behavior/ui/SettingsNumberInput';
import { ParameterStepSlider } from '../sections/provider/ui/cards/ParameterStepSlider';
import { TokenBudgetControl } from '../sections/provider/ui/cards/TokenBudgetControl';
import './SettingsNumericControlsPreview.css';

/** 中文：展示状态只控制原型，不映射真实请求状态。 */
export interface SettingsNumericControlsPreviewProps {
  /** 中文：正常、处理中、能力未知与输入错误四种验收状态。 */
  state?: 'ready' | 'busy' | 'unknown' | 'error';
}

/** 中文：原型文案集中管理，正式接入时迁入现有多语言资源。 */
const TEXT = {
  title: '参数与数值',
  subtitle: '轻量调节，明确反馈',
  appearance: '界面表现',
  opacity: '悬浮层透明度',
  opacityHelp: '降低透明度，减少对面试画面的遮挡。',
  generation: '模型参数',
  output: '最大生成长度',
  outputHelp: '限制一次回答的生成长度。',
  context: '上下文上限',
  customContext: '自定义上下文上限',
  contextHelp: '默认自动管理；仅在需要时限制可用窗口。',
  automatic: '自动 · 模型窗口 128K',
  reasoning: '思考强度',
  reasoningHelp: '仅显示模型实际支持的档位。',
  precision: '语音调优',
  capture: '采集窗口',
  captureHelp: '每个语音窗口的采集时长。',
  unit: '秒',
  invalid: '请输入 10–60 的整数；未提交的值不会生效。',
  unknown: '模型上限尚未提供，暂不显示自定义长度控件。',
  busy: '正在读取参数，控件暂不可编辑。',
  preview: '视觉预览 · 不会更改你的设置',
};
/** 中文：对应 DeepSeek 能力快照的 low/high/max，而非人为补齐强度。 */
const EFFORTS = ['低', '高', '最高'];

export function SettingsNumericControlsPreview({
  state = 'ready',
}: SettingsNumericControlsPreviewProps) {
  const [opacity, setOpacity] = useState(85);
  const [output, setOutput] = useState<number | undefined>(8192);
  const [customContext, setCustomContext] = useState(false);
  const [context, setContext] = useState<number | undefined>(65536);
  const [effort, setEffort] = useState(1);
  const [capture, setCapture] = useState(30);
  const [invalid, setInvalid] = useState(state === 'error');
  const rangeStyle = {
    '--numeric-progress': `${((opacity - 20) / 80) * 100}%`,
  } as CSSProperties;
  return (
    <main className="numeric-preview">
      <header>
        <h1>{TEXT.title}</h1>
        <p>{TEXT.subtitle}</p>
      </header>
      <fieldset disabled={state === 'busy'}>
        <section>
          <h2>{TEXT.appearance}</h2>
          <div className="numeric-module">
            <div className="numeric-row numeric-row--range">
              <div>
                <label htmlFor="numeric-opacity">{TEXT.opacity}</label>
                <p>{TEXT.opacityHelp}</p>
              </div>
              <div className="numeric-continuous">
                <output data-testid="opacity-value" htmlFor="numeric-opacity">
                  {opacity}%
                </output>
                <input
                  id="numeric-opacity"
                  aria-label={TEXT.opacity}
                  type="range"
                  min={20}
                  max={100}
                  step={1}
                  value={opacity}
                  style={rangeStyle}
                  onChange={event => setOpacity(Number(event.target.value))}
                />
              </div>
            </div>
          </div>
        </section>
        <section>
          <h2>{TEXT.generation}</h2>
          <div className="numeric-module">
            {state === 'unknown' ? (
              <p className="numeric-notice">{TEXT.unknown}</p>
            ) : (
              <>
                <div className="numeric-row numeric-row--steps">
                  <p className="numeric-help">{TEXT.outputHelp}</p>
                  <TokenBudgetControl
                    label={TEXT.output}
                    value={output}
                    range={{ min: 1, max: 32768 }}
                    onChange={setOutput}
                  />
                </div>
                <div className="numeric-row numeric-context">
                  <BehaviorSwitchGroup
                    className="numeric-switch"
                    label={TEXT.customContext}
                    checked={customContext}
                    onChange={setCustomContext}
                  />
                  <p>{TEXT.contextHelp}</p>
                  {customContext ? (
                    <div className="numeric-steps">
                      <TokenBudgetControl
                        label={TEXT.context}
                        value={context}
                        kind="context"
                        range={{ min: 8192, max: 131072 }}
                        onChange={setContext}
                      />
                    </div>
                  ) : (
                    <output className="numeric-auto">{TEXT.automatic}</output>
                  )}
                </div>
              </>
            )}
            <div className="numeric-row numeric-row--effort">
              <div className="numeric-parameter-title">
                <span className="numeric-label">{TEXT.reasoning}</span>
                <output>{EFFORTS[effort]}</output>
              </div>
              <p>{TEXT.reasoningHelp}</p>
              <div className="numeric-steps">
                <ParameterStepSlider
                  label={TEXT.reasoning}
                  value={effort}
                  max={EFFORTS.length - 1}
                  valueText={EFFORTS[effort]}
                  getMarkLabel={index => EFFORTS[index]}
                  getMarkCaption={index => EFFORTS[index]}
                  onChange={setEffort}
                />
              </div>
            </div>
          </div>
        </section>
        <section>
          <h2>{TEXT.precision}</h2>
          <div className="numeric-module">
            <div className="numeric-row numeric-row--precision">
              <div>
                <span className="numeric-label">{TEXT.capture}</span>
                <p>{TEXT.captureHelp}</p>
              </div>
              <div
                className="numeric-precision"
                data-invalid={invalid}
                onChangeCapture={event => {
                  const target = event.target;
                  if (target instanceof HTMLInputElement)
                    setInvalid(!target.validity.valid || target.value === '');
                }}
              >
                <SettingsNumberInput
                  className="numeric-input"
                  ariaLabel={TEXT.capture}
                  min={10}
                  max={60}
                  step={1}
                  value={capture}
                  onValueChange={setCapture}
                />
                <span className="numeric-unit">{TEXT.unit}</span>
              </div>
              {invalid ? (
                <p role="alert" className="numeric-error">
                  {TEXT.invalid}
                </p>
              ) : null}
            </div>
          </div>
        </section>
      </fieldset>
      <footer>{state === 'busy' ? TEXT.busy : TEXT.preview}</footer>
    </main>
  );
}
