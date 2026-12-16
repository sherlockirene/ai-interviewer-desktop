// 用户确认退出或更新、开发信号触发退出后，允许窗口关闭而不再次确认。
let requested = false;
export const setWindowsQuitRequested = (value: boolean): void => {
  requested = value;
};
export const isWindowsQuitRequested = (): boolean => requested;
