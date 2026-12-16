// Shared macOS release architecture naming and compatibility helpers.
export type MacReleaseArch = 'arm64' | 'x64';

/** Validates that a runtime architecture can produce a supported macOS build. */
export const normalizeMacReleaseArch = (arch: string): MacReleaseArch => {
  if (arch === 'arm64' || arch === 'x64') {
    return arch;
  }
  throw new Error(`unsupported macOS release architecture: ${arch}`);
};

/** Returns the architecture-specific packaged app path from electron-builder. */
export const getMacAppOutDir = (
  version: string,
  arch: MacReleaseArch
): string =>
  `dist/v${version}/${arch === 'arm64' ? 'mac-arm64' : 'mac'}/面试舱.app`;

/** Returns an unambiguous downloadable macOS artifact filename. */
export const getMacArtifactName = (
  version: string,
  arch: MacReleaseArch,
  extension: 'dmg' | 'zip'
): string => `ai-interviewer-v${version}-mac-${arch}.${extension}`;

/** Preserves the legacy Apple Silicon feed while isolating the Intel feed. */
export const getMacUpdateBaseUrl = (
  baseUrl: string,
  arch: MacReleaseArch
): string => {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');
  return arch === 'arm64' ? normalizedBaseUrl : `${normalizedBaseUrl}/x64`;
};

/** Makes electron-builder's target architecture explicit. */
export const getElectronBuilderArchFlag = (
  arch: MacReleaseArch
): '--arm64' | '--x64' => (arch === 'arm64' ? '--arm64' : '--x64');

/** Prevents an x64 Node process under Rosetta from publishing an Intel build. */
export const isRosettaReleaseRuntime = (
  hardwareArch: string,
  runtimeArch: string,
  translated: boolean
): boolean =>
  hardwareArch === 'arm64' && runtimeArch === 'x64' && translated;
