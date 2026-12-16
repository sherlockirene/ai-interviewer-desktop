import i18n from 'i18n';
import { beforeEach } from 'vitest';

/** 复习领域历史 fixture 以中文 UI 文案验收，避免依赖全局测试语言。 */
await i18n.changeLanguage('zh-CN');

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});
