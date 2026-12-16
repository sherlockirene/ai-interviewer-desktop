// Windows 正式安装身份和可公开构建信息；签名凭据不进入此结构。
import { prerelease, valid } from 'semver';

export const WINDOWS_RELEASE_APP_ID = 'cn.simpleloop.interviewer';
export const WINDOWS_RELEASE_APP_NAME = 'ai-interviewer';

export interface WindowsReleaseMetadata {
  channel: 'windows-release';
  version: string;
  commit: string;
  apiBaseUrl: string;
  updateBaseUrl: string;
  signingMode: 'unsigned' | 'unsigned-rc' | 'certificate';
  publisherName?: string;
}

const publicHttpsUrl = (value: unknown): string => {
  if (typeof value !== 'string')
    throw new Error('windows_release_url_required');
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/\.[a-z]{2,}$/i.test(url.hostname) ||
    url.hostname.endsWith('.local')
  )
    throw new Error('windows_release_public_https_required');
  return url.href.replace(/\/+$/, '');
};

/** 启动和构建使用相同校验，拒绝测试后端、Mac feed 以及未明确的构建身份。 */
export const parseWindowsReleaseMetadata = (
  value: unknown
): WindowsReleaseMetadata => {
  if (!value || typeof value !== 'object')
    throw new Error('windows_release_metadata_invalid');
  const input = value as Record<string, unknown>;
  if (
    input.channel !== 'windows-release' ||
    typeof input.version !== 'string' ||
    valid(input.version) !== input.version ||
    typeof input.commit !== 'string' ||
    !/^[a-f0-9]{40}$/.test(input.commit) ||
    !['unsigned', 'unsigned-rc', 'certificate'].includes(
      String(input.signingMode)
    )
  )
    throw new Error('windows_release_metadata_invalid');
  const apiBaseUrl = publicHttpsUrl(input.apiBaseUrl);
  const updateBaseUrl = publicHttpsUrl(input.updateBaseUrl);
  if (!new URL(updateBaseUrl).pathname.endsWith('/windows/x64'))
    throw new Error('windows_release_feed_not_isolated');
  if (input.signingMode === 'unsigned-rc' && !prerelease(input.version))
    throw new Error('windows_unsigned_candidate_required');
  const publisherName =
    typeof input.publisherName === 'string'
      ? input.publisherName.trim()
      : undefined;
  if (input.signingMode === 'certificate' && !publisherName)
    throw new Error('windows_publisher_required');
  return {
    channel: 'windows-release',
    version: input.version,
    commit: input.commit,
    apiBaseUrl,
    updateBaseUrl,
    signingMode: input.signingMode as WindowsReleaseMetadata['signingMode'],
    ...(publisherName ? { publisherName } : {}),
  };
};
