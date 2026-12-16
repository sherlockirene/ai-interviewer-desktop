import { describe, expect, it } from 'vitest';
import { resolveRecordingsDirectory } from '../recordingsDirectory';

describe('录音目录', () => {
  it('仅在显式测试模式使用隔离目录', () => {
    expect(resolveRecordingsDirectory({ platform: 'darwin', home: '/users/test', env: { E2E_TEST: 'true', E2E_RECORDINGS_DIR: '/tmp/interview-e2e/recordings' } })).toBe('/tmp/interview-e2e/recordings');
    expect(resolveRecordingsDirectory({ platform: 'darwin', home: '/users/test', env: { E2E_RECORDINGS_DIR: '/tmp/interview-e2e/recordings' } })).toBe('/users/test/Library/Application Support/ai-interviewer/recordings');
  });
  it('拒绝测试模式下的相对目录并保留旧默认路径', () => {
    expect(() => resolveRecordingsDirectory({ platform: 'darwin', home: '/users/test', env: { E2E_TEST: 'true', E2E_RECORDINGS_DIR: 'relative' } })).toThrow();
    expect(resolveRecordingsDirectory({ platform: 'linux', home: '/users/test', env: {} })).toBe('/users/test/.ai-interviewer/recordings');
  });
});
