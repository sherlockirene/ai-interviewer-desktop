// 独立 Windows 正式配置；所有参数经过校验后由本地 Windows 构建器使用。
import {
  createWindowsReleaseConfiguration,
  resolveWindowsReleaseBuild,
} from './scripts/windowsReleaseBuild';

export default createWindowsReleaseConfiguration(
  resolveWindowsReleaseBuild(process.env),
  process.env
);
