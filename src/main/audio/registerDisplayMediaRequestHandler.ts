// Registers the main-process handler used by renderer system-audio capture.
import { desktopCapturer, session } from 'electron';

/** 中文：显示媒体来源处理依赖；测试可替换 Electron 桌面来源查询。 */
export type DisplayMediaRequestHandlerDependencies = {
  /** 中文：主进程查询屏幕来源的函数。 */
  getSources: typeof desktopCapturer.getSources;
};

const defaultDependencies: DisplayMediaRequestHandlerDependencies = {
  getSources: options => desktopCapturer.getSources(options),
};

/**
 * 注册系统音频的唯一显示媒体采集入口。
 *
 * 预加载进程只调用 navigator.mediaDevices.getDisplayMedia；主进程在这里
 * 选择屏幕来源，并明确把 Electron 的 loopback 音频交给该请求。
 */
export const registerDisplayMediaRequestHandler = (
  /** 中文：主进程桌面来源依赖；生产环境使用 Electron 默认实现。 */
  dependencies: DisplayMediaRequestHandlerDependencies = defaultDependencies
): void => {
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    void dependencies
      .getSources({
        types: ['screen'],
        /** 中文：系统音频不需要预览图，1x1 仅用于保持来源可用。 */
        thumbnailSize: { width: 1, height: 1 },
      })
      .then(sources => {
        const source = sources[0];
        if (!source) {
          callback({});
          return;
        }
        callback({
          /** 中文：把主进程发现的屏幕来源交给显示媒体请求。 */
          video: source,
          /** 中文：请求桌面回送音频，不读取麦克风设备。 */
          audio: 'loopback',
        });
      })
      .catch(() => {
        // 中文：来源查询失败时显式拒绝请求，让上层展示可诊断的采集失败状态。
        callback({});
      });
  });
};
