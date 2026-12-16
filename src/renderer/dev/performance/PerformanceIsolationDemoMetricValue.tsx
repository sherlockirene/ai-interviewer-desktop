// 开发性能 Demo 的单项指标展示。

/** 单项 Demo 指标展示的页面输入。 */
export interface PerformanceIsolationDemoMetricValueProps {
  /** 中文：指标的短标题。 */
  label: string;
  /** 中文：要展示的当前指标值。 */
  value: number | string;
  /** 中文：自动化测试定位用的稳定标识。 */
  testId: string;
}

export function PerformanceIsolationDemoMetricValue({
  label,
  value,
  testId,
}: PerformanceIsolationDemoMetricValueProps) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p data-testid={testId} className="tabular-nums text-sm text-foreground">
        {value}
      </p>
    </div>
  );
}
