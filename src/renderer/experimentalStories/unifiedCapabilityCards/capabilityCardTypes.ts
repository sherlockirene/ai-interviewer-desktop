import type { CapabilityCardView } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/capability/capabilityCardTypes';
/** 中文：实验场景仅复用正式展示协议，组合数据不进入生产依赖。 */
import type { CapabilitySource } from 'shared/capabilities/capabilitySelection';
export type * from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/capability/capabilityCardTypes';
export interface CapabilityCardScenario {
  /** 中文：场景稳定身份。 */ key: string;
  /** 中文：画廊外部的能力类别。 */ category: string;
  /** 中文：初始来源。 */ initialSource: CapabilitySource;
  /** 中文：当前场景可用来源的完整投影。 */ variants: Partial<
    Record<CapabilitySource, CapabilityCardView>
  >;
}
