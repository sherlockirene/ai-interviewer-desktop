import type { CloudEntity, CloudTokenSource } from './types';

/** 词云展示映射只引用中央色表；实体类型保留其分类辨识，不定义私有主题。 */
export type WordCloudThemeConfig = {
  /** 容器表面与边界。 */
  panelClass: string;
  /** 词云专属主题舞台，深浅配色由中央色表负责。 */
  canvasClass: string;
  /** SVG 连线起点颜色。 */
  lineStart: string;
  /** SVG 连线中点颜色。 */
  lineMid: string;
  /** SVG 连线终点颜色。 */
  lineEnd: string;
  /** 词条来源的分类色，不使用成功/失败状态色。 */
  tokenToneClass: Record<CloudTokenSource, string>;
};

export const WORD_CLOUD_THEME: Record<CloudEntity, WordCloudThemeConfig> = {
  resume: {
    panelClass: 'bg-[var(--ui-cloud-base)]',
    canvasClass: 'ui-word-cloud',
    lineStart: 'var(--ui-cloud-teal)',
    lineMid: 'var(--ui-cloud-teal)',
    lineEnd: 'var(--ui-cloud-blue)',
    tokenToneClass: {
      basic: 'text-[var(--ui-cloud-ink)]',
      education: 'text-[var(--ui-cloud-teal)]',
      work: 'text-[var(--ui-cloud-teal)]',
      project: 'text-[var(--ui-cloud-violet)]',
      skill: 'text-[var(--ui-cloud-blue)]',
    },
  },
  job: {
    panelClass: 'bg-[var(--ui-cloud-base)]',
    canvasClass: 'ui-word-cloud',
    lineStart: 'var(--ui-cloud-blue)',
    lineMid: 'var(--ui-cloud-blue)',
    lineEnd: 'var(--ui-cloud-violet)',
    tokenToneClass: {
      basic: 'text-[var(--ui-cloud-ink)]',
      education: 'text-[var(--ui-cloud-violet)]',
      work: 'text-[var(--ui-cloud-blue)]',
      project: 'text-[var(--ui-cloud-violet)]',
      skill: 'text-[var(--ui-cloud-teal)]',
    },
  },
};

export const TOKEN_SIZE_CLASS: Record<number, string> = {
  1: 'text-[length:var(--ui-font-size-13px)]',
  2: 'text-[length:var(--ui-font-size-15px)]',
  3: 'text-[length:var(--ui-font-size-18px)]',
  4: 'text-[length:var(--ui-font-size-21px)]',
};
