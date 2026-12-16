// ECharts Core 的共享按需注册入口，业务组件不得直接依赖 ECharts。
import {
  BarChart,
  CustomChart,
  GaugeChart,
  GraphChart,
  HeatmapChart,
  LineChart,
  PieChart,
  RadarChart,
  ScatterChart,
} from 'echarts/charts';
import {
  AriaComponent,
  CalendarComponent,
  DatasetComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

use([
  RadarChart,
  PieChart,
  BarChart,
  HeatmapChart,
  LineChart,
  ScatterChart,
  CustomChart,
  GaugeChart,
  GraphChart,
  TooltipComponent,
  DatasetComponent,
  GridComponent,
  GraphicComponent,
  LegendComponent,
  VisualMapComponent,
  AriaComponent,
  CalendarComponent,
  SVGRenderer,
]);
