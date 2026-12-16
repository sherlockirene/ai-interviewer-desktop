import {resolve} from 'node:path';
import {verifyLocalModelRuntimeResources} from './src/main/localModels/verifyRuntimeResources';
import { LOCAL_MODEL_RUNTIME_RESOURCES } from './scripts/localModelPackaging';
// 独立 Windows 测试安装器，不继承 Mac 的签名、资源或更新钩子。
import type { Configuration } from 'electron-builder';
import { main, resources } from './package.json';
import { resolveWindowsTestOutputDirectory } from './scripts/windowsTestBuild';
import { getDevFolder } from './src/lib/electron-app/release/utils/path';
import {
  WINDOWS_TEST_APP_ID,
  WINDOWS_TEST_APP_NAME,
  WINDOWS_TEST_PRODUCT_NAME,
} from './src/shared/windowsTestChannel';

export default {
  extends: null,
  appId: WINDOWS_TEST_APP_ID,
  productName: WINDOWS_TEST_PRODUCT_NAME,
  executableName: WINDOWS_TEST_APP_NAME,
  directories: {
    app: getDevFolder(main),
    output: resolveWindowsTestOutputDirectory(process.env),
  },
  nativeRebuilder: 'legacy',
  extraMetadata: {
    name: WINDOWS_TEST_APP_NAME,
    releaseChannel: 'windows-test',
  },
  publish: null,
  afterPack: context => { verifyLocalModelRuntimeResources(resolve(context.appOutDir, 'resources'), 'win-x64'); },
  files: ['**/*', '!**/.env*'],
  extraResources: [
    { from: 'EULA.md', to: 'EULA.md' },
    { from: 'resources/qdrant', to: 'qdrant', filter: ['qdrant.exe'] },
    ...LOCAL_MODEL_RUNTIME_RESOURCES,
    {
      from: 'resources/windows-test/build.json',
      to: 'windows-test-build.json',
    },
  ],
  win: {
    icon: `${resources}/build/icons/icon.ico`,
    extraResources: [
      {
        from: `${resources}/build/icons/icon.ico`,
        to: 'windows-titlebar-icon.ico',
      },
    ],
    target: [{ target: 'nsis', arch: ['x64'] }],
    artifactName: 'ai-interviewer-test-${version}-windows-${arch}-setup.${ext}',
    signAndEditExecutable: true,
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    allowElevation: false,
    packElevateHelper: false,
    deleteAppDataOnUninstall: false,
    runAfterFinish: false,
  },
} satisfies Configuration;
