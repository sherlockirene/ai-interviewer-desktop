// Windows 测试构建配置；缺少显式后端或提交身份时拒绝构建。
import {
  WINDOWS_TEST_QDRANT_URL,
  parseWindowsTestMetadata,
} from '../src/shared/windowsTestChannel';

/** CI 和本地构建共用的公开元数据解析，不读取任何 .env 文件。 */
export const resolveWindowsTestBuild = (env: NodeJS.ProcessEnv) =>
  parseWindowsTestMetadata({
    channel: 'windows-test',
    apiBaseUrl: env.WINDOWS_TEST_API_BASE_URL,
    commit: env.GITHUB_SHA,
    buildNumber: env.GITHUB_RUN_NUMBER,
  });

/** 中文：允许为一次性本地验收指定隔离产物目录，避免覆盖既有安装包。 */
export const resolveWindowsTestOutputDirectory = (env: NodeJS.ProcessEnv) => {
  const outputName = env.WINDOWS_TEST_OUTPUT_NAME?.trim();
  if (!outputName) return 'dist/windows-test';
  if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(outputName)) {
    throw new Error('windows_test_output_name_invalid');
  }
  return `dist/${outputName}`;
};

/** 将测试后端和向量服务固定到同一构建快照，清空正式更新地址。 */
export const createWindowsTestBuildEnvironment = (
  env: NodeJS.ProcessEnv
): NodeJS.ProcessEnv => {
  const metadata = resolveWindowsTestBuild(env);
  return {
    ...env,
    BUILD_CHANNEL: 'windows-test',
    API_BASE_URL: metadata.apiBaseUrl,
    VITE_QDRANT_URL: WINDOWS_TEST_QDRANT_URL,
    QDRANT_URL: WINDOWS_TEST_QDRANT_URL,
    ELECTRON_UPDATE_BASE_URL: '',
    ELECTRON_UPDATE_DOWNLOAD_URL: '',
    CSC_IDENTITY_AUTO_DISCOVERY: 'false',
  };
};
