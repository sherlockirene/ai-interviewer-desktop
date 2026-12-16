// Shared C-style field classes for SettingsPage inputs and selects.

const SETTINGS_FIELD_C_BASE = [
  'ui-field rounded-md border border-[var(--ui-input-border)] bg-[var(--ui-surface-input)] text-[color:var(--ui-text-primary)]',
  'transition-colors duration-150',
  'hover:border-[var(--ui-input-border)] hover:bg-[var(--ui-surface-input)]',
  'focus:outline-none',
  'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

export const SETTINGS_INPUT_C_SM = [
  'h-8 w-full px-2 text-sm',
  SETTINGS_FIELD_C_BASE,
].join(' ');

export const SETTINGS_INPUT_C_XS = [
  'h-8 w-full px-2 text-xs',
  SETTINGS_FIELD_C_BASE,
].join(' ');

export const SETTINGS_SELECT_C_SM = [
  'h-8 w-full appearance-none px-2 pr-7 text-sm',
  SETTINGS_FIELD_C_BASE,
].join(' ');

export const SETTINGS_SELECT_C_XS = [
  'h-8 w-full appearance-none px-2 pr-7 text-xs',
  SETTINGS_FIELD_C_BASE,
].join(' ');
