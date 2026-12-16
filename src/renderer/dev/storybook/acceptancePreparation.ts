// 中文：场景只声明有限的正式操作与可观测就绪条件，不携带 JSX、CSS 或任意回调。
import type { SettingsPageProps } from 'renderer/features/settings/ui/SettingsPage/types/SettingsPage.types';

/** 中文：复用正式设置分类身份，避免场景使用不存在的分类字符串。 */
export type AcceptanceSettingsSection = NonNullable<
  SettingsPageProps['initialSectionId']
>;

/** 中文：现有页面的只读就绪信号。 */
export type AcceptanceReadyTarget =
  | { /** 中文：按正式页面 heading 定位。 */ kind: 'heading'; name: string }
  | { /** 中文：按正式页面可见文字定位。 */ kind: 'text'; name: string }
  | {
      /** 中文：按正式组件已有状态标识定位。 */ kind: 'selector';
      selector: string;
    };

/** 中文：能力矩阵唯一允许的准备操作类别，扩展类别必须同时扩展公共执行器。 */
export type AcceptancePreparation =
  | {
      /** 中文：打开持久通知收件箱并确认首次提示的正式操作可用。 */
      kind: 'local-model-notice';
    }
  | {
      /** 中文：从首次提示通知进入正式本地模型选择器。 */
      kind: 'local-model-picker';
    }
  | {
      /** 中文：通过正式场景入口朗读并停止当前题干。 */ kind: 'question-speech';
      context: 'review' | 'exam';
    }
  | { /** 中文：使用正式会话操作准备工作台状态。 */ kind: 'interview' }
  | {
      /** 中文：点击正式设置分类按钮。 */ kind: 'settings';
      section: AcceptanceSettingsSection;
      /** 中文：通过正式能力页签进入对应域，不改变业务路由。 */
      domain?: 'ai' | 'embedding' | 'stt' | 'tts' | 'ocr';
      /** 中文：等待正式组件完成异步资源检查。 */
      ready?: AcceptanceReadyTarget;
    }
  | {
      /** 中文：等待正式路由完成数据恢复。 */ kind: 'ready';
      target: AcceptanceReadyTarget;
    };
