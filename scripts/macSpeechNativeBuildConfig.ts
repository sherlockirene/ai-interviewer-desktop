// macOS Speech 原生模块的本机架构选择与 Rosetta 防护规则。

/** 架构判定只依赖的宿主信息，便于构建脚本和测试复用。 */
export interface MacSpeechBuildHost {
  hardwareArch: string;
  nodeArch: string;
  translated: boolean;
}

export type MacSpeechBuildArch = 'arm64' | 'x64';

/**
 * 只允许在原生 Node 环境构建当前硬件产物，禁止 Rosetta 和交叉编译。
 */
export const resolveMacSpeechBuildArch = (
  host: MacSpeechBuildHost
): MacSpeechBuildArch => {
  if (host.translated) {
    throw new Error(
      `Rosetta runtime is not supported: hardware=${host.hardwareArch}, node=${host.nodeArch}`
    );
  }
  if (host.hardwareArch === 'arm64' && host.nodeArch === 'arm64') {
    return 'arm64';
  }
  if (host.hardwareArch === 'x86_64' && host.nodeArch === 'x64') {
    return 'x64';
  }
  throw new Error(
    `Native architecture mismatch: hardware=${host.hardwareArch}, node=${host.nodeArch}`
  );
};
