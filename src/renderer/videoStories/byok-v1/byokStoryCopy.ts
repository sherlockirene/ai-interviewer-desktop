/** E06 approved black-screen copy; the hook is on-screen only. */
export const BYOK_HOOK_COPY_LINES = [
  '我已经有自己的 AI 服务了，',
  '可以使用吗？',
] as const;
export const BYOK_DEFINITION_COPY_LINES = [
  'BYOK：用自己的 API Key，',
  '模型由你选。',
] as const;
export const BYOK_HOOK_COPY = BYOK_HOOK_COPY_LINES.join('');
export const BYOK_DEFINITION_COPY = BYOK_DEFINITION_COPY_LINES.join('');
