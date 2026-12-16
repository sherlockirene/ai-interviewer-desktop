// 中文：通知视觉实验使用的非真实用户示例。
/** 中文：演示通知仅包含用户可见的安全字段。 */
export interface PreviewMessage {
  /** 中文：示例记录标识。 */ id: string;
  /** 中文：任务结果。 */ title: string;
  /** 中文：结果和处理建议。 */ description: string;
  /** 中文：来源和发生时间。 */ context: string;
  /** 中文：日期分组。 */ day: '今天' | '昨天';
  /** 中文：阅读状态。 */ read: boolean;
  /** 中文：提醒级别。 */ level: 'error' | 'warning' | 'success' | 'info';
  /** 中文：可前往的示例目标。 */ action?: string;
  /** 中文：同一任务重复次数。 */ count?: number;
}

export const EXAMPLE_MESSAGES: PreviewMessage[] = [
  {
    id: 'next',
    title: '模拟面试出题失败',
    description: '回答已保存，暂时无法生成下一题。',
    context: '模拟面试 · C++ 软件工程师  ·  14:32',
    day: '今天',
    read: false,
    level: 'error',
    action: '前往处理',
    count: 2,
  },
  {
    id: 'voice',
    title: '语音服务暂不可用',
    description: '无法连接语音服务，检查服务状态后可继续使用。',
    context: '语音与采集 · 11:16',
    day: '今天',
    read: false,
    level: 'warning',
    action: '查看设置',
  },
  {
    id: 'job',
    title: '岗位信息提取完成',
    description: '岗位要求已整理，可以继续准备面试。',
    context: '模拟面试 · 后端开发工程师  ·  09:42',
    day: '今天',
    read: true,
    level: 'success',
  },
  {
    id: 'review',
    title: '整轮复盘已生成',
    description: '本轮面试的复盘与改进建议已准备好。',
    context: '实时面试 · 后端开发工程师  ·  18:24',
    day: '昨天',
    read: true,
    level: 'info',
    action: '查看复盘',
  },
];
