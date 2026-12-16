// 中文：精确入口缺口与能力说明共用矩阵，不另建生产页面清单。
/** 中文：缺口必须明确指向生产路由或设置分类。 */
export type AcceptanceEntry =
  | { /** 中文：正式路径模板。 */ kind: 'route'; path: string }
  | {
      /** 中文：正式设置分类身份。 */ kind: 'settings-section';
      section: string;
    };

export interface AcceptanceCoverageGap {
  /** 中文：Docs 展示的能力名称。 */ capability: string;
  /** 中文：尚未接入的具体原因，不能留空。 */ reason: string;
  /** 中文：有入口缺口时精确登记；状态缺口仍可仅作说明。 */
  entry?: AcceptanceEntry;
}
