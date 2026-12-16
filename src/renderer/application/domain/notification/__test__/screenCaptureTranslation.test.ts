/** 中文：通知在启动时创建，正文与动作须在显示时跟随当前语言。 */
import {expect,it} from 'vitest';
import i18n from 'i18n';
import {SCREEN_CAPTURE_FAILED_NOTIFICATION,SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION} from '../mappings/shared/notificationMappingCatalog';
import {resolveNotificationTranslation} from 'renderer/shared/ui/NotificationHost/resolveNotificationTranslation';
it('keeps screenshot permission and retry notifications translatable after language changes',async()=>{
 const original=i18n.language;
 try{
  await i18n.changeLanguage('zh-CN');
  expect(resolveNotificationTranslation(SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION.messageTranslation,SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION.message!)).toBe('屏幕录制权限未开启，需要授权后才能截取面试题目。');
  for(const [notification,key] of [[SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION,'actions.goToSettings'],[SCREEN_CAPTURE_FAILED_NOTIFICATION,'actions.retry']] as const){
   expect(resolveNotificationTranslation(notification.action!.labelTranslation,notification.action!.label)).toBe(i18n.t(key,{ns:'notification'}));
  }
  await i18n.changeLanguage('en');
  expect(resolveNotificationTranslation(SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION.messageTranslation,'fallback')).toBe(i18n.t('ocr.screenCapturePermissionDenied',{ns:'notification'}));
 }finally{await i18n.changeLanguage(original);}
});
