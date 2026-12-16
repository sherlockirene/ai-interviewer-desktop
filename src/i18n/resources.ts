import authEn from '../locales/en/auth.json';
import commonEn from '../locales/en/common.json';
import interviewEn from '../locales/en/interview.json';
import notificationEn from '../locales/en/notification.json';
import reviewPlanEn from '../locales/en/reviewPlan.json';
import settingsEn from '../locales/en/settings.json';
import videoStoriesEn from '../locales/en/videoStories.json';
import authZhCn from '../locales/zh-CN/auth.json';
import commonZhCn from '../locales/zh-CN/common.json';
import interviewZhCn from '../locales/zh-CN/interview.json';
import notificationZhCn from '../locales/zh-CN/notification.json';
import reviewPlanZhCn from '../locales/zh-CN/reviewPlan.json';
import settingsZhCn from '../locales/zh-CN/settings.json';
import videoStoriesZhCn from '../locales/zh-CN/videoStories.json';

export const I18N_NAMESPACES = [
  'common',
  'settings',
  'auth',
  'interview',
  'notification',
  'reviewPlan',
  'videoStories',
] as const;

export const I18N_SUPPORTED_LANGUAGES = ['zh-CN', 'en'] as const;

export type SupportedLanguage = (typeof I18N_SUPPORTED_LANGUAGES)[number];

export const i18nResources = {
  'zh-CN': {
    common: commonZhCn,
    settings: settingsZhCn,
    auth: authZhCn,
    interview: interviewZhCn,
    notification: notificationZhCn,
    reviewPlan: reviewPlanZhCn,
    videoStories: videoStoriesZhCn,
  },
  en: {
    common: commonEn,
    settings: settingsEn,
    auth: authEn,
    interview: interviewEn,
    notification: notificationEn,
    reviewPlan: reviewPlanEn,
    videoStories: videoStoriesEn,
  },
} as const;
