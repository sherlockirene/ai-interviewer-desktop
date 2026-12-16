// Aggregated auth session UI model exports for compatibility.
export * from './sessionStateRules';
export * from './sessionTextMapper';
export * from './sessionViewModel';

/** 中文：仅将新格式体验账号转换为可交付的短账号。 */
export const formatAccountDisplay = (email: string): string => {
  const match = /^([2-9a-hjkmnp-z]{8})@account\.invalid$/i.exec(email);
  return match
    ? `${match[1].slice(0, 4)}-${match[1].slice(4)}`.toUpperCase()
    : email;
};
