// 正式 Windows 包必须明确生产后端、专属 feed、版本及签名策略，并与 Mac/测试包隔离。
import { describe, expect, it } from 'vitest';

const env = {
  WINDOWS_RELEASE_VERSION: '0.2.8-rc.1',
  GITHUB_SHA: 'f63e42e540872ff0ec8cc561ea344dc5bb09c4dd',
  API_BASE_URL: 'https://api.example.com',
  WINDOWS_UPDATE_BASE_URL: 'https://downloads.example.com/releases/windows/x64',
  WINDOWS_SIGNING_MODE: 'unsigned-rc',
};
const load = async () => {
  const module = await import('../windowsReleaseBuild').catch(() => null);
  expect(module?.resolveWindowsReleaseBuild).toBeTypeOf('function');
  if (!module) throw new Error('windows_release_build_missing');
  return module;
};

describe('Windows production build configuration', () => {
  it('accepts an explicitly unsigned ordinary release without changing its version', async () => {
    const module = await load();
    const input = { ...env, WINDOWS_RELEASE_VERSION: '0.2.9', WINDOWS_SIGNING_MODE: 'unsigned' };
    const metadata = module.resolveWindowsReleaseBuild(input);
    expect(metadata).toMatchObject({ version: '0.2.9', signingMode: 'unsigned' });
    const config = module.createWindowsReleaseConfiguration(metadata, input);
    expect(config.publish).toMatchObject({ channel: 'latest' });
    expect(module.createWindowsReleaseBuildEnvironment({ ...input, CSC_LINK: 'old-certificate' }))
      .toMatchObject({ CSC_LINK: '', WIN_CSC_LINK: '', CSC_IDENTITY_AUTO_DISCOVERY: 'false' });
  });
  it('requires explicit production configuration and does not fall back to the LAN test backend', async () => {
    const module = await load();
    expect(() => module.resolveWindowsReleaseBuild({})).toThrow();
    expect(() => module.resolveWindowsReleaseBuild({ ...env, API_BASE_URL: 'http://192.168.1.10:8787' })).toThrow();
    expect(() => module.resolveWindowsReleaseBuild({ ...env, WINDOWS_UPDATE_BASE_URL: 'https://downloads.example.com/releases/latest' })).toThrow();
    expect(() => module.resolveWindowsReleaseBuild({ ...env, API_BASE_URL: 'https://user:secret@api.example.com' })).toThrow();
  });

  it('only permits an explicitly unsigned candidate when the version has a prerelease identifier', async () => {
    const module = await load();
    expect(module.resolveWindowsReleaseBuild(env)).toMatchObject({ version: '0.2.8-rc.1', signingMode: 'unsigned-rc' });
    expect(() => module.resolveWindowsReleaseBuild({ ...env, WINDOWS_RELEASE_VERSION: '0.2.8' })).toThrow();
  });

  it('requires signing material and a public publisher identity for certificate builds', async () => {
    const module = await load();
    expect(() => module.resolveWindowsReleaseBuild({ ...env, WINDOWS_RELEASE_VERSION: '0.2.8', WINDOWS_SIGNING_MODE: 'certificate' })).toThrow();
    expect(module.resolveWindowsReleaseBuild({ ...env, WINDOWS_RELEASE_VERSION: '0.2.8', WINDOWS_SIGNING_MODE: 'certificate', WIN_CSC_LINK: 'file:///private/certificate.pfx', WINDOWS_PUBLISHER_NAME: 'Example Company' })).toMatchObject({ version: '0.2.8', signingMode: 'certificate', publisherName: 'Example Company' });
  });

  it('generates a formal NSIS installer with a Windows feed and no Mac or test resources', async () => {
    const module = await load();
    const metadata = module.resolveWindowsReleaseBuild(env);
    const config = module.createWindowsReleaseConfiguration(metadata, env);
    expect(config).toMatchObject({ extends: null, appId: 'cn.simpleloop.interviewer', productName: '面试舱', executableName: 'ai-interviewer', extraMetadata: { name: 'ai-interviewer', version: '0.2.8-rc.1', releaseChannel: 'windows-release' }, publish: { provider: 'generic', url: env.WINDOWS_UPDATE_BASE_URL }, win: { target: [{ target: 'nsis', arch: ['x64'] }] } });
    expect(JSON.stringify(config.extraResources)).not.toMatch(/mac-speech|windows-test/);
    expect(config.nsis).toMatchObject({ perMachine: false, deleteAppDataOnUninstall: false });
    expect(config.afterPack).toBeTypeOf('function');
    expect(config.afterSign).toBeUndefined();
    expect(config.extraMetadata?.author).toEqual({ name: '面试舱' });
  });

  it('embeds only public metadata and builds with the explicit production API and Windows feed', async () => {
    const module = await load();
    const sensitiveEnv = { ...env, WIN_CSC_KEY_PASSWORD: 'private-value', WINDOWS_TEST_API_BASE_URL: 'http://192.168.1.10:8787' };
    expect(JSON.stringify(module.resolveWindowsReleaseBuild(sensitiveEnv))).not.toMatch(/private-value|certificate\.pfx|192\.168/);
    expect(module.createWindowsReleaseBuildEnvironment(sensitiveEnv)).toMatchObject({ BUILD_CHANNEL: 'windows-release', API_BASE_URL: env.API_BASE_URL, ELECTRON_UPDATE_BASE_URL: env.WINDOWS_UPDATE_BASE_URL, ELECTRON_UPDATE_PROVIDER: 'github' });
  });

  it('rejects unsafe output directory overrides', async () => {
    const module = await load();
    const metadata = module.resolveWindowsReleaseBuild(env);
    expect(() => module.createWindowsReleaseConfiguration(metadata, { ...env, WINDOWS_RELEASE_OUTPUT_NAME: '..\\old-packages' })).toThrow();
    expect(module.createWindowsReleaseConfiguration(metadata, { ...env, WINDOWS_RELEASE_OUTPUT_NAME: 'windows-rc-build-1' }).directories?.output).toBe('dist/windows-rc-build-1');
  });
});
