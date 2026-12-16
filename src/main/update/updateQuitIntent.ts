// 显式安装更新时跳过窗口的退出确认；普通关闭仍保留用户的确认设置。
let updateQuitRequested = false;

/** 更新器完成回收后才允许进入更新退出阶段。 */
export const setUpdateQuitRequested = (requested: boolean): void => {
  updateQuitRequested = requested;
};

/** 主窗口关闭时读取，避免 NSIS 更新被第二次退出确认拦住。 */
export const isUpdateQuitRequested = (): boolean => updateQuitRequested;
