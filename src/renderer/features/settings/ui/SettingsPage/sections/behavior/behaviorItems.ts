// Shared behavior-section item helpers.
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export const BEHAVIOR_CARD_CLASS_NAME = [
  'flex flex-col gap-2 rounded-xl px-4 py-3',
  UI_SURFACE.surface1,
  UI_SURFACE.ring,
].join(' ');

export const BEHAVIOR_SWITCH_CARD_CLASS_NAME = [
  'flex items-center justify-between gap-4 border-t border-[var(--ui-border)] px-0 py-2 md:col-span-2',
].join(' ');
