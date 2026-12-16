/** STT 语义绘制层的中央颜色角色；待处理、稳定与修正不是操作选中态。 */
export const WAVEFORM_ROLES = {
  rail: '--ui-waveform-rail',
  pending: '--ui-waveform-pending',
  stable: '--ui-waveform-stable',
  live: '--ui-waveform-live',
  patchDrop: '--ui-waveform-drop',
  patchTighten: '--ui-waveform-tighten',
  separator: '--ui-waveform-separator',
  envelopeTop: '--ui-waveform-envelope-top',
  envelopeMid: '--ui-waveform-envelope-mid',
  envelopeLow: '--ui-waveform-envelope-low',
  envelopeEnd: '--ui-waveform-envelope-end',
  stableMarker: '--ui-waveform-stable-marker',
} as const;

/** DOM 波形使用 CSS 变量；Canvas 必须先通过主题绘制适配层读取计算色值。 */
export const WAVEFORM_COLOR = Object.fromEntries(
  Object.entries(WAVEFORM_ROLES).map(([key, role]) => [key, `var(${role})`])
) as Record<keyof typeof WAVEFORM_ROLES, string>;
