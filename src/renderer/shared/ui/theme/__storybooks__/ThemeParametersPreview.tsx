// 参数预览复用正式控件；修改只进入展示内存。
import { useState } from 'react';
import { SettingsNumberInput } from 'renderer/features/settings/ui/SettingsPage/sections/behavior/ui/SettingsNumberInput';
import { ParameterStepSlider } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/ParameterStepSlider';
import { ParameterSwitch } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/ParameterSwitch';
import { TokenBudgetControl } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/TokenBudgetControl';

const TEXT = {
  output: '最大生成 Token',
  context: '上下文上限',
  thinking: '启用思考',
  effort: '思考强度',
  levels: ['低', '中', '高'],
  interval: '提交间隔',
  seconds: '秒',
};

export function ThemeParametersPreview() {
  const [output, setOutput] = useState<number | undefined>(8192);
  const [context, setContext] = useState<number | undefined>(131072);
  const [thinking, setThinking] = useState(true);
  const [effort, setEffort] = useState(1);
  const [interval, setIntervalValue] = useState(8);
  return (
    <div className="space-y-7">
      <TokenBudgetControl
        label={TEXT.output}
        range={{ min: 1, max: 65536 }}
        value={output}
        onChange={setOutput}
      />
      <TokenBudgetControl
        label={TEXT.context}
        kind="context"
        range={{ min: 8192, max: 262144 }}
        value={context}
        onChange={setContext}
      />
      <div className="space-y-4">
        <ParameterSwitch
          label={TEXT.thinking}
          checked={thinking}
          onChange={setThinking}
        />
        {thinking ? (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{TEXT.effort}</span>
              <output className="text-foreground">{TEXT.levels[effort]}</output>
            </div>
            <ParameterStepSlider
              label={TEXT.effort}
              value={effort}
              max={2}
              valueText={TEXT.levels[effort]}
              getMarkLabel={index => TEXT.levels[index]}
              getMarkCaption={index => TEXT.levels[index]}
              onChange={setEffort}
            />
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
        <span>{TEXT.interval}</span>
        <span className="flex items-center gap-2">
          <SettingsNumberInput
            ariaLabel={TEXT.interval}
            className=""
            value={interval}
            min={1}
            max={30}
            step={1}
            onValueChange={setIntervalValue}
          />
          <span>{TEXT.seconds}</span>
        </span>
      </div>
    </div>
  );
}
