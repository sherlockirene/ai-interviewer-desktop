// STT 启动的桥接结果；取消不能通过会丢失属性的 Error/DOMException 传递。
/** 成功保持 void 兼容现有调用；主动取消使用可克隆的普通对象。 */
// biome-ignore lint/suspicious/noConfusingVoidType: 兼容现有 Promise<void> 桥接宿主和调用方。
export type SttStartResult = void | Readonly<{ status: 'cancelled' }>;
