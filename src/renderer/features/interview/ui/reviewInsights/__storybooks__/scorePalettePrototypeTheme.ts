// 中文：只定义复盘图表的中性表面角色，各方案共用正式业务语义色。

/** 中文：一套配色在浅色与深色模式下共用的页面表面角色。 */
export interface ScorePaletteSurfaceRoles {
  /** 中文：内容区外侧的大面积画布背景。 */
  canvas: string;
  /** 中文：主要图表与信息模块的背景。 */
  card: string;
  /** 中文：信息岛等浮起内容的背景。 */
  raised: string;
  /** 中文：输入、徽标等嵌入式内容的背景。 */
  base: string;
  /** 中文：卡片与控件边界的中性线条。 */
  border: string;
  /** 中文：图表坐标网格线。 */
  chartGrid: string;
  /** 中文：雷达图等图表内部的轻微填充。 */
  chartWash: string;
  /** 中文：被选中维度的中性底色。 */
  selectedSurface: string;
  /** 中文：被选中维度的中性边界。 */
  selectedBorder: string;
}

/** 中文：故事页可切换的六组表面配色；不包含评分或图例语义色。 */
export const SCORE_PALETTE_PROTOTYPE_VARIANTS = {
  coolMist: {
    label: '冷雾蓝',
    light: {
      canvas: '#EDF1F7',
      card: '#F8FAFD',
      raised: '#F0F4F9',
      base: '#FBFCFE',
      border: '#D7DFE9',
      chartGrid: '#D2DBE6',
      chartWash: '#E7EDF4',
      selectedSurface: '#E7EEF8',
      selectedBorder: '#A9BCD7',
    },
    dark: {
      canvas: '#181C23',
      card: '#212630',
      raised: '#292F39',
      base: '#1C2129',
      border: '#3A424F',
      chartGrid: '#414B59',
      chartWash: '#242A34',
      selectedSurface: '#303947',
      selectedBorder: '#5C6D87',
    },
  },
  warmPorcelain: {
    label: '暖瓷',
    light: {
      canvas: '#F4F1EA',
      card: '#FCFAF5',
      raised: '#F5F1E9',
      base: '#FBF9F4',
      border: '#DED8CD',
      chartGrid: '#D7D0C4',
      chartWash: '#ECE7DE',
      selectedSurface: '#F0EADD',
      selectedBorder: '#C6B99F',
    },
    dark: {
      canvas: '#1D1B18',
      card: '#26231F',
      raised: '#302C26',
      base: '#211F1B',
      border: '#48433B',
      chartGrid: '#514A40',
      chartWash: '#2A2722',
      selectedSurface: '#373129',
      selectedBorder: '#7A6C54',
    },
  },
  blueSlate: {
    label: '蓝灰',
    light: {
      canvas: '#EAF1F6',
      card: '#F8FBFD',
      raised: '#EEF4F8',
      base: '#F8FBFD',
      border: '#CFDCE6',
      chartGrid: '#CAD7E0',
      chartWash: '#E3EDF4',
      selectedSurface: '#DCEAF3',
      selectedBorder: '#9BB8CA',
    },
    dark: {
      canvas: '#161D25',
      card: '#202B36',
      raised: '#293744',
      base: '#1A2631',
      border: '#3A4C5C',
      chartGrid: '#465967',
      chartWash: '#263440',
      selectedSurface: '#2B3D4B',
      selectedBorder: '#63879D',
    },
  },
  pearlGraphite: {
    label: '珍珠石墨',
    light: {
      canvas: '#F4F5F7',
      card: '#FCFCFD',
      raised: '#F0F1F4',
      base: '#F8F9FB',
      border: '#DCE0E7',
      chartGrid: '#DEDEE5',
      chartWash: '#F6F6F8',
      selectedSurface: '#E9EBF0',
      selectedBorder: '#ADB6C3',
    },
    dark: {
      canvas: '#191B20',
      card: '#22252B',
      raised: '#2B2E36',
      base: '#1D2026',
      border: '#383D48',
      chartGrid: '#41464F',
      chartWash: '#28282E',
      selectedSurface: '#30353D',
      selectedBorder: '#687483',
    },
  },
  sage: {
    label: '鼠尾草',
    light: {
      canvas: '#EDF2EE',
      card: '#F8FBF8',
      raised: '#F0F5F1',
      base: '#FAFCFA',
      border: '#D2DED4',
      chartGrid: '#CDD9CF',
      chartWash: '#E6EEE7',
      selectedSurface: '#DFEBE1',
      selectedBorder: '#A4BEA8',
    },
    dark: {
      canvas: '#171F1B',
      card: '#202A24',
      raised: '#29352E',
      base: '#1B251F',
      border: '#3A4A3F',
      chartGrid: '#43554A',
      chartWash: '#253129',
      selectedSurface: '#2D3C33',
      selectedBorder: '#68846F',
    },
  },
  lavenderSlate: {
    label: '雾紫石板',
    light: {
      canvas: '#F0EFF5',
      card: '#FBFAFD',
      raised: '#F3F1F7',
      base: '#FCFBFD',
      border: '#DAD6E4',
      chartGrid: '#D2CDDE',
      chartWash: '#ECEAF2',
      selectedSurface: '#E7E3F0',
      selectedBorder: '#B3A9C5',
    },
    dark: {
      canvas: '#1D1B24',
      card: '#27242F',
      raised: '#312D3A',
      base: '#211F29',
      border: '#494454',
      chartGrid: '#514B60',
      chartWash: '#2B2835',
      selectedSurface: '#393344',
      selectedBorder: '#796A95',
    },
  },
} as const satisfies Record<
  string,
  {
    label: string;
    light: ScorePaletteSurfaceRoles;
    dark: ScorePaletteSurfaceRoles;
  }
>;

/** 中文：用于故事参数校验的稳定配色方案标识。 */
export type ScorePalettePrototypeVariant =
  keyof typeof SCORE_PALETTE_PROTOTYPE_VARIANTS;

/** 中文：两块大卡共用中性灰阶，只按表面层级区分，不改数据语义色。 */
export const SCORE_REVIEW_AREA_PALETTES = {
  light: {
    singleCard: 'pearlGraphite',
    fullSession: 'pearlGraphite',
  },
  dark: {
    singleCard: 'pearlGraphite',
    fullSession: 'pearlGraphite',
  },
} as const satisfies Record<
  'light' | 'dark',
  Record<'singleCard' | 'fullSession', ScorePalettePrototypeVariant>
>;

/** 中文：按系统式主次表面分层，亮暗模式均避免给整块区域叠加色相。 */
export const SCORE_REVIEW_AREA_SURFACES = {
  light: {
    singleCard: { background: '#FCFCFD', border: '#C9CED6' },
    fullSession: {
      background: '#EAEDF1',
      border: '#C4CAD3',
      diagnosisSurface: '#E1E4E9',
      diagnosisBorder: '#C1C7D0',
    },
  },
  dark: {
    singleCard: { background: '#22252B', border: '#3B4048' },
    fullSession: {
      background: '#292D34',
      border: '#464B54',
      diagnosisSurface: '#30343B',
      diagnosisBorder: '#484D56',
    },
  },
} as const;

/** 中文：复盘分区共用中性网格线，保留图表数据自身的彩色语义。 */
export const SCORE_REVIEW_AREA_CHART_GRID = {
  light: {
    singleCard: '#D8DCE2',
    fullSession: '#D8DCE2',
  },
  dark: {
    singleCard: '#41464F',
    fullSession: '#41464F',
  },
} as const satisfies Record<
  'light' | 'dark',
  Record<'singleCard' | 'fullSession', string>
>;
