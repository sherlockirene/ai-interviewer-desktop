// 测试诊断使用白名单字段，绝不序列化原始日志、配置或错误。
import {
  type WindowsTestMetadata,
  parseWindowsTestMetadata,
} from '../shared/windowsTestChannel';

interface DiagnosticInput {
  metadata: WindowsTestMetadata;
  versions: { app: string; electron: string; node: string };
  systemVersion: string;
  arch: string;
  qdrantStatus: string;
  // 允许调用者传入额外信息，但序列化只读取已声明的白名单。
  [key: string]: unknown;
}

/** 读取既有状态，不申请权限、不录音、不执行推理。 */
export const buildWindowsTestDiagnostics = (input: DiagnosticInput) => {
  const metadata = parseWindowsTestMetadata(input.metadata);
  const qdrant = ['idle', 'starting', 'running', 'failed', 'disabled'].includes(
    input.qdrantStatus
  )
    ? input.qdrantStatus
    : 'not_tested';
  const manifest = input.manifest as Record<string, unknown> | undefined;
  const version = (value: unknown): string =>
    typeof value === 'string' && /^[a-zA-Z0-9.+-]{1,64}$/.test(value)
      ? value
      : 'unknown';
  return {
    schemaVersion: 1,
    channel: metadata.channel,
    buildNumber: metadata.buildNumber,
    commit: metadata.commit,
    backendOrigin: new URL(metadata.apiBaseUrl).origin,
    versions: {
      app: input.versions.app,
      electron: input.versions.electron,
      node: input.versions.node,
    },
    system: { version: input.systemVersion, arch: input.arch },
    resources: {
      target: version(manifest?.target),
      runtimeVersion: version(manifest?.runtimeVersion),
      modelVersion: version(manifest?.modelVersion),
    },
    checks: {
      qdrant,
      sqlite: 'not_tested',
      localStt: 'not_tested',
      microphone: 'not_tested',
      systemAudio: 'not_tested',
    },
  };
};

/** 用户取消不写文件；保存失败只暴露稳定错误码。 */
export const exportWindowsTestDiagnostics = async (input: {
  report: object;
  choosePath: () => Promise<string | undefined>;
  write: (path: string, contents: string) => Promise<void>;
  showError: (code: string) => void;
}): Promise<'saved' | 'cancelled' | 'failed'> => {
  try {
    const path = await input.choosePath();
    if (!path) return 'cancelled';
    await input.write(path, JSON.stringify(input.report, null, 2));
    return 'saved';
  } catch {
    input.showError('diagnostic_save_failed');
    return 'failed';
  }
};
