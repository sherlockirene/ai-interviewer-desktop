/** 中文：测试通过真实菜单入口操作卡片，不依赖已移除的常驻破坏性按钮。 */
import { fireEvent } from '@testing-library/react';
export function openCapabilityMenu(card: Element | null) {
  const trigger = card?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
  if (trigger?.getAttribute('aria-expanded') === 'false') fireEvent.click(trigger);
}
