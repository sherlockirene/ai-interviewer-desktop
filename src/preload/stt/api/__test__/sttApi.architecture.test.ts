import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const apiSource = readFileSync(
  path.resolve(__dirname, '..', 'sttApi.ts'),
  'utf8'
);
const listeningSource = readFileSync(
  path.resolve(__dirname, '..', 'sttListeningCoordinator.ts'),
  'utf8'
);
const liveSessionSource = readFileSync(
  path.resolve(__dirname, '..', 'sttLiveSessionController.ts'),
  'utf8'
);
const fileSource = readFileSync(
  path.resolve(__dirname, '..', 'sttFileTranscriptionCoordinator.ts'),
  'utf8'
);
const validationHookSource = readFileSync(
  path.resolve(
    __dirname,
    '../../../../renderer/features/settings/hooks/validation/useSttValidation.ts'
  ),
  'utf8'
);

describe('STT API 编排边界', () => {
  it('本地与云端持续识别直接复用同一个终态清理回调', () => {
    expect(listeningSource.match(/onTerminal: finalizeLiveSession/g)).toHaveLength(2);
    expect(listeningSource.match(/const finalizeLiveSession = async/g)).toHaveLength(1);
    expect(listeningSource).not.toContain('onTerminal: async () => {');
  });
  it('启动失败的公共证据只由外层统一停止，不在三个执行分支重复收口', () => {
    const startup = listeningSource.slice(
      listeningSource.indexOf('const startListening = async'),
      listeningSource.indexOf('const startListeningWithRoute = async')
    );
    // 中文：运行时终态回调保留各自的停止；异常后重新抛出的重复分支必须删除。
    expect(startup).not.toMatch(
      /catch \(error\) \{\s*await stopAudioEvidenceCapture\(\)(?:\.catch\(\(\) => undefined\))?;\s*throw error;/
    );
    expect(startup).toContain('await cancelSttStartAttemptPreparation(startAttempt)');
    expect(startup).toContain('await stopAudioEvidenceCapture();');
  });
  it('所有执行形态在分叉前共用一份采集、权限和证据准备', () => {
    expect(listeningSource.match(/prepareSttAudioCapture\(/g)).toHaveLength(1);
    expect(listeningSource.match(/ensureAudioAccess\(/g)).toHaveLength(1);
    expect(listeningSource.match(/startAudioEvidenceCapture\(\{/g)).toHaveLength(1);
    const preparation = listeningSource.indexOf('ensureAudioAccess(');
    const localStart = listeningSource.indexOf('if (localSessionBinding)');
    expect(preparation).toBeLessThan(localStart);
  });
  it('由 Facade 委托实时和文件编排，不直接持有具体分支实现', () => {
    expect(apiSource).toContain('createSttListeningCoordinator');
    expect(listeningSource).toContain('createSttFileTranscriptionCoordinator');
    expect(fileSource).toContain('createSttFileTranscriptionCoordinator');
    expect(apiSource).not.toContain('const startListening = async');
    expect(apiSource).not.toContain('const createStreamingFileSession =');
    expect(apiSource).not.toContain('createSttStreamingSessionRuntime({');
  });

  it('暴露通用凭证校验入口，不暴露厂商专属方法', () => {
    expect(listeningSource).toContain('validateCredentials');
    expect(listeningSource).not.toContain('validateTencentByokCredentials');
    expect(validationHookSource).toContain('validateCredentials');
    expect(validationHookSource).not.toContain('validateTencentByokCredentials');
  });

  it('由实时会话控制器持有本地与云端运行时及其配置扩展', () => {
    expect(liveSessionSource).toContain('createSttStreamingSessionRuntime');
    expect(liveSessionSource).toContain('startLocalSession');
    expect(liveSessionSource).toContain('startStreamingSession');
    expect(liveSessionSource).toContain('type ActiveLiveSession');
    expect(liveSessionSource).toContain("kind: 'local'");
    expect(liveSessionSource).toContain("kind: 'streaming'");
    expect(liveSessionSource).toContain('updateConfig');
    expect(liveSessionSource).toContain('listInputDevices');
    expect(listeningSource).not.toContain('activeLocalSessionRuntime');
    expect(listeningSource).not.toContain('activeStreamingSessionRuntime');
    expect(listeningSource).not.toContain('createSttStreamingSessionRuntime({');
  });
});
