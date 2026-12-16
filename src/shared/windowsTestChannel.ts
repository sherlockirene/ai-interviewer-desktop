// Windows 测试包的固定身份与可公开构建元数据。
export const WINDOWS_TEST_APP_ID = 'cn.simpleloop.interviewer.windows-test';
export const WINDOWS_TEST_APP_NAME = 'ai-interviewer-windows-test';
export const WINDOWS_TEST_PRODUCT_NAME = '面试舱测试版';
export const WINDOWS_TEST_QDRANT_URL = 'http://127.0.0.1:16333';

export interface WindowsTestMetadata {
  channel: 'windows-test';
  apiBaseUrl: string;
  commit: string;
  buildNumber: string;
}

/** 校验测试后端及构建身份，禁止隐式生产回退或携带凭据的 URL。 */
export const parseWindowsTestMetadata = (
  value: unknown
): WindowsTestMetadata => {
  if (!value || typeof value !== 'object')
    throw new Error('test_metadata_invalid');
  const input = value as Record<string, unknown>;
  if (
    input.channel !== 'windows-test' ||
    typeof input.commit !== 'string' ||
    !/^[a-f0-9]{40}$/.test(input.commit) ||
    typeof input.buildNumber !== 'string' ||
    !/^\d{1,12}$/.test(input.buildNumber) ||
    typeof input.apiBaseUrl !== 'string'
  )
    throw new Error('test_metadata_invalid');
  const url = new URL(input.apiBaseUrl);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const parts = url.hostname.split('.').map(Number);
  const privateLan =
    parts.length === 4 &&
    parts.every(part => Number.isInteger(part) && part >= 0 && part <= 255) &&
    (parts[0] === 10 ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168));
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && (local || privateLan))) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error('test_backend_invalid');
  }
  return {
    channel: 'windows-test',
    apiBaseUrl: url.href.replace(/\/$/, ''),
    commit: input.commit,
    buildNumber: input.buildNumber,
  };
};
