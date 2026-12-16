import { ipcMain } from 'electron'

import type { WindowCreationByIPC, BrowserWindowOrNull } from 'shared/types'
//让主进程注册一个监听器，监听来自渲染进程的 IPC 请求，
// 一旦请求来了，就创建一个窗口并执行对应回调。
export function registerWindowCreationByIPC({
  channel,
  callback,
  window: createWindow,
}: WindowCreationByIPC) {
  let window: BrowserWindowOrNull

  ipcMain.handle(channel, event => {
    if (!createWindow || window) return

    window = createWindow() as NonNullable<BrowserWindowOrNull>

    window.on('closed', () => {
      window = null
    })

    callback?.(window, event)
  })
}
