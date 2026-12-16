import { writeFile } from 'node:fs/promises';
// 中文：通知导出的主进程入口。
import { dialog, ipcMain } from 'electron';
/** 中文：用户选择的导出格式和已序列化内容。 */
export interface NotificationExportInput {
  /** 中文：文本或结构化 JSON。 */
  format: 'text' | 'json';
  /** 中文：通知安全历史，不包含活动请求上下文。 */
  contents: string;
}

/** 中文：主进程保存对话框和文件写入依赖。 */
export interface NotificationExportDependencies {
  /** 中文：选择保存位置，取消返回空。 */
  save(format: NotificationExportInput['format']): Promise<string | null>;
  /** 中文：写入指定文件。 */
  write(path: string, contents: string): Promise<void>;
}

/** 中文：只向用户明确选择的位置写入，不将取消当成失败。 */
export async function exportNotificationFile(
  input: NotificationExportInput,
  deps: NotificationExportDependencies
): Promise<'saved' | 'cancelled' | 'failed'> {
  try {
    const path = await deps.save(input.format);
    if (!path) return 'cancelled';
    await deps.write(path, input.contents);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** 中文：注册仅允许导出通知文本的保存对话框。 */
export function registerNotificationExportIpc(): void {
  ipcMain.handle(
    'notification:export',
    async (_event, input: NotificationExportInput) => {
      if (
        !input ||
        !['json', 'text'].includes(input.format) ||
        typeof input.contents !== 'string' ||
        input.contents.length > 2_000_000
      )
        return 'failed';
      return exportNotificationFile(input, {
        save: async format => {
          const extension = format === 'json' ? 'json' : 'txt';
          const result = await dialog.showSaveDialog({
            defaultPath: `notifications.${extension}`,
            filters: [
              { name: extension.toUpperCase(), extensions: [extension] },
            ],
          });
          return result.canceled ? null : (result.filePath ?? null);
        },
        write: (path, contents) => writeFile(path, contents, 'utf8'),
      });
    }
  );
}
