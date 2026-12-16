import { resolve } from 'node:path';
// Windows 正式候选包配置，独立于 Mac 发布配置与 Windows 测试身份。
import type { Configuration } from 'electron-builder';
import { displayName, main, resources } from '../package.json';
import { getDevFolder } from '../src/lib/electron-app/release/utils/path';
import { verifyLocalModelRuntimeResources } from '../src/main/localModels/verifyRuntimeResources';
import {
  WINDOWS_RELEASE_APP_ID,
  WINDOWS_RELEASE_APP_NAME,
  type WindowsReleaseMetadata,
  parseWindowsReleaseMetadata,
} from '../src/shared/windowsReleaseChannel';
import { embedWindowsUpdateConfig } from './embedWindowsUpdateConfig';
import { LOCAL_MODEL_RUNTIME_RESOURCES } from './localModelPackaging';

/** 构建要求显式公开参数；证书只从进程环境传入，不序列化。 */
export const resolveWindowsReleaseBuild = (
  env: NodeJS.ProcessEnv
): WindowsReleaseMetadata => {
  const metadata = parseWindowsReleaseMetadata({
    channel: 'windows-release',
    version: env.WINDOWS_RELEASE_VERSION,
    commit: env.GITHUB_SHA,
    apiBaseUrl: env.API_BASE_URL,
    updateBaseUrl: env.WINDOWS_UPDATE_BASE_URL,
    signingMode: env.WINDOWS_SIGNING_MODE,
    publisherName: env.WINDOWS_PUBLISHER_NAME,
  });
  if (
    metadata.signingMode === 'certificate' &&
    !env.WIN_CSC_LINK &&
    !env.CSC_LINK
  ) {
    throw new Error('windows_signing_certificate_required');
  }
  return metadata;
};

/** 显式构建快照，防止本地 Mac .env.release 或旧测试变量污染本次构建。 */
export const createWindowsReleaseBuildEnvironment = (
  env: NodeJS.ProcessEnv
): NodeJS.ProcessEnv => {
  const metadata = resolveWindowsReleaseBuild(env);
  return {
    ...env,
    BUILD_CHANNEL: 'windows-release',
    API_BASE_URL: metadata.apiBaseUrl,
    QDRANT_URL: 'http://127.0.0.1:6333',
    VITE_QDRANT_URL: 'http://127.0.0.1:6333',
    ELECTRON_UPDATE_BASE_URL: metadata.updateBaseUrl,
    ELECTRON_UPDATE_DOWNLOAD_URL: metadata.updateBaseUrl,
    ELECTRON_UPDATE_PROVIDER: 'github',
    ...(metadata.signingMode !== 'certificate'
      ? { CSC_IDENTITY_AUTO_DISCOVERY: 'false', CSC_LINK: '', WIN_CSC_LINK: '' }
      : {}),
  };
};

/** 仅生成安装器与 Windows feed，不上传或继承 Mac afterPack/afterSign。 */
export const createWindowsReleaseConfiguration = (
  metadata: WindowsReleaseMetadata,
  env: NodeJS.ProcessEnv
): Configuration => {
  const name =
    env.WINDOWS_RELEASE_OUTPUT_NAME ??
    `windows-release-v${metadata.version}-${metadata.commit.slice(0, 9)}`;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9.+-]*$/.test(name))
    throw new Error('windows_release_output_name_invalid');
  return {
    extends: null,
    appId: WINDOWS_RELEASE_APP_ID,
    productName: displayName,
    executableName: WINDOWS_RELEASE_APP_NAME,
    directories: { app: getDevFolder(main), output: `dist/${name}` },
    nativeRebuilder: 'legacy',
    extraMetadata: {
      name: WINDOWS_RELEASE_APP_NAME,
      author: { name: metadata.publisherName ?? displayName },
      version: metadata.version,
      releaseChannel: 'windows-release',
    },
    files: ['**/*', '!**/.env*'],
    extraResources: [
      { from: 'EULA.md', to: 'EULA.md' },
      { from: 'resources/qdrant', to: 'qdrant', filter: ['qdrant.exe'] },
      ...LOCAL_MODEL_RUNTIME_RESOURCES,
      {
        from: 'resources/windows-release/build.json',
        to: 'windows-release-build.json',
      },
    ],
    publish: {
      provider: 'generic',
      channel: 'latest',
      url: metadata.updateBaseUrl,
    },
    afterPack: async context => {
      verifyLocalModelRuntimeResources(
        resolve(context.appOutDir, 'resources'),
        'win-x64'
      );
      await embedWindowsUpdateConfig(context.appOutDir, {
        ...metadata,
        provider:
          env.ELECTRON_UPDATE_PROVIDER === 'generic' ? 'generic' : 'github',
      });
    },
    forceCodeSigning: metadata.signingMode === 'certificate',
    win: {
      icon: `${resources}/build/icons/icon.ico`,
      extraResources: [
        {
          from: `${resources}/build/icons/icon.ico`,
          to: 'windows-titlebar-icon.ico',
        },
      ],
      target: [{ target: 'nsis', arch: ['x64'] }],
      artifactName: 'ai-interviewer-v${version}-windows-${arch}-setup.${ext}',
      signAndEditExecutable: true,
      ...(metadata.publisherName
        ? { publisherName: metadata.publisherName }
        : {}),
    },
    nsis: {
      oneClick: true,
      perMachine: false,
      allowElevation: false,
      packElevateHelper: false,
      deleteAppDataOnUninstall: false,
      runAfterFinish: false,
    },
  };
};
