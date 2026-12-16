// Unit tests for architecture-aware macOS release paths and feed URLs.
import { describe, expect, it } from 'vitest';

import {
  getMacAppOutDir,
  getMacArtifactName,
  getMacUpdateBaseUrl,
  getElectronBuilderArchFlag,
  isRosettaReleaseRuntime,
  normalizeMacReleaseArch,
} from '../releaseArchitecture';

describe('macOS release architecture', () => {
  it.each(['arm64', 'x64'] as const)(
    'accepts the supported %s architecture',
    arch => {
      expect(normalizeMacReleaseArch(arch)).toBe(arch);
    }
  );

  it('rejects unsupported architectures before publishing', () => {
    expect(() => normalizeMacReleaseArch('ia32')).toThrow(
      'unsupported macOS release architecture'
    );
  });

  it('resolves electron-builder app output directories by architecture', () => {
    expect(getMacAppOutDir('0.0.37', 'arm64')).toBe(
      'dist/v0.0.37/mac-arm64/面试舱.app'
    );
    expect(getMacAppOutDir('0.0.37', 'x64')).toBe(
      'dist/v0.0.37/mac/面试舱.app'
    );
  });

  it('includes architecture in downloadable artifact names', () => {
    expect(getMacArtifactName('0.0.37', 'arm64', 'dmg')).toBe(
      'ai-interviewer-v0.0.37-mac-arm64.dmg'
    );
    expect(getMacArtifactName('0.0.37', 'x64', 'zip')).toBe(
      'ai-interviewer-v0.0.37-mac-x64.zip'
    );
  });

  it('keeps the legacy arm64 feed and isolates the Intel feed', () => {
    const baseUrl = 'https://example.com/releases/latest';

    expect(getMacUpdateBaseUrl(baseUrl, 'arm64')).toBe(baseUrl);
    expect(getMacUpdateBaseUrl(baseUrl, 'x64')).toBe(`${baseUrl}/x64`);
  });

  it('maps release architectures to explicit electron-builder flags', () => {
    expect(getElectronBuilderArchFlag('arm64')).toBe('--arm64');
    expect(getElectronBuilderArchFlag('x64')).toBe('--x64');
  });

  it('detects Rosetta before a release can publish the wrong architecture', () => {
    expect(isRosettaReleaseRuntime('arm64', 'x64', true)).toBe(true);
    expect(isRosettaReleaseRuntime('arm64', 'arm64', false)).toBe(false);
    expect(isRosettaReleaseRuntime('x64', 'x64', false)).toBe(false);
  });
});
