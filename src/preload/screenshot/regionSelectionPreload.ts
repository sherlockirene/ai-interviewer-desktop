// 框选窗口仅能读取自己的快照、提交矩形或取消，不能调用主应用业务 API。
import { contextBridge, ipcRenderer } from 'electron';
import { REGION_CAPTURE_CHANNELS } from '../../shared/screenshot/regionCapture';
import type {
  RegionCaptureApi,
  RegionRect,
} from '../../shared/screenshot/regionCapture';

const api: RegionCaptureApi = {
  snapshot: () => ipcRenderer.invoke(REGION_CAPTURE_CHANNELS.snapshot),
  select: (rect: RegionRect) =>
    ipcRenderer.invoke(REGION_CAPTURE_CHANNELS.select, rect),
  cancel: () => ipcRenderer.invoke(REGION_CAPTURE_CHANNELS.cancel),
};
contextBridge.exposeInMainWorld('regionCapture', api);
