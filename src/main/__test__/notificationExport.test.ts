// 中文：导出必须调用本机保存对话框，并区分取消和写入失败。
import { describe, expect, it, vi } from 'vitest';
import * as service from '../notificationExport';

const electron = vi.hoisted(() => ({ handle: vi.fn(), showSaveDialog: vi.fn() }));
vi.mock('electron', () => ({ ipcMain: { handle: electron.handle }, dialog: { showSaveDialog: electron.showSaveDialog } }));

describe('通知导出', () => {
  it('注册受限的导出通道并拒绝无效参数', async () => {
    expect(typeof service.registerNotificationExportIpc).toBe('function');
    service.registerNotificationExportIpc();
    const handler = electron.handle.mock.calls.at(-1)?.[1];
    expect(await handler({}, { format: 'other', contents: 'x' })).toBe('failed');
    expect(electron.showSaveDialog).not.toHaveBeenCalled();
  });
  it('写入失败时返回失败状态供页面提示', async () => {
    await expect(service.exportNotificationFile(
      { format: 'json', contents: '[]' },
      { save: vi.fn().mockResolvedValue('/tmp/notice.json'), write: vi.fn().mockRejectedValue(new Error('disk full')) }
    )).resolves.toBe('failed');
  });
  it('用户选定位置后写入内容，取消时不写入', async () => {
    expect(typeof service.exportNotificationFile).toBe('function');
    const save = vi.fn().mockResolvedValueOnce('/tmp/notice.json').mockResolvedValueOnce(null);
    const write = vi.fn().mockResolvedValue(undefined);
    expect(await service.exportNotificationFile({ format: 'json', contents: '[]' }, { save, write })).toBe('saved');
    expect(write).toHaveBeenCalledWith('/tmp/notice.json', '[]');
    expect(await service.exportNotificationFile({ format: 'text', contents: '通知' }, { save, write })).toBe('cancelled');
    expect(write).toHaveBeenCalledTimes(1);
  });
});
