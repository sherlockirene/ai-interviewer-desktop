// Tencent BYOK API3.0 validation helper for STT settings.
import { createHmac, createHash } from 'node:crypto';
import type { AppError } from 'shared/appError';

const TENCENT_STS_HOST = 'sts.tencentcloudapi.com';
const TENCENT_STS_ACTION = 'GetCallerIdentity';
const TENCENT_STS_VERSION = '2018-08-13';
const TENCENT_STS_SERVICE = 'sts';
const TENCENT_STS_PATH = '/';
const TENCENT_STS_REGION = 'ap-guangzhou';

const hmacSha256 = (key: string | Buffer, content: string): Buffer =>
  createHmac('sha256', key).update(content, 'utf8').digest();

const sha256Hex = (content: string): string =>
  createHash('sha256').update(content, 'utf8').digest('hex');

const mapTencentValidationError = (input: {
  status?: number;
  code?: string;
}): AppError => {
  const code = input.code ?? '';
  if (code === 'AuthFailure.SecretIdNotFound') {
    return {
      code: 'provider_not_configured',
      reason: 'tencent_secret_id_not_found',
    };
  }
  if (code === 'AuthFailure.SignatureFailure') {
    return {
      code: 'provider_not_configured',
      reason: 'tencent_secret_key_invalid',
    };
  }
  if (code === 'AuthFailure.SignatureExpire') {
    return {
      code: 'provider_not_configured',
      reason: 'tencent_clock_skew',
    };
  }
  if (input.status === 401 || input.status === 403) {
    return {
      code: 'provider_not_configured',
      reason: 'tencent_auth_failed',
    };
  }
  return {
    code: 'retryable',
    reason: code || 'tencent_validation_failed',
  };
};

const buildAuthorizationHeader = (input: {
  secretId: string;
  secretKey: string;
  timestamp: number;
  payload: string;
}): string => {
  const date = new Date(input.timestamp * 1000).toISOString().slice(0, 10);
  const hashedPayload = sha256Hex(input.payload);
  const canonicalHeaders = `content-type:application/json; charset=utf-8
host:${TENCENT_STS_HOST}
x-tc-action:${TENCENT_STS_ACTION.toLowerCase()}
`;
  const signedHeaders = 'content-type;host;x-tc-action';
  const canonicalRequest = [
    'POST',
    TENCENT_STS_PATH,
    '',
    canonicalHeaders,
    signedHeaders,
    hashedPayload,
  ].join('\n');
  const credentialScope = `${date}/${TENCENT_STS_SERVICE}/tc3_request`;
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(input.timestamp),
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const secretDate = hmacSha256(`TC3${input.secretKey}`, date);
  const secretService = hmacSha256(secretDate, TENCENT_STS_SERVICE);
  const secretSigning = hmacSha256(secretService, 'tc3_request');
  const signature = createHmac('sha256', secretSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');
  return [
    'TC3-HMAC-SHA256',
    `Credential=${input.secretId}/${credentialScope},`,
    `SignedHeaders=${signedHeaders},`,
    `Signature=${signature}`,
  ].join(' ');
};

export const validateTencentByokCredential = async (input: {
  secretId: string;
  secretKey: string;
}): Promise<{ ok: boolean; error?: AppError }> => {
  const secretId = input.secretId.trim();
  const secretKey = input.secretKey.trim();
  if (!secretId || !secretKey) {
    return { ok: false, error: { code: 'provider_not_configured' } };
  }
  const timestamp = Math.floor(Date.now() / 1000);
  // STS 公共参数：Region 必须通过 X-TC-Region 请求头传递。
  const payload = '{}';
  const authorization = buildAuthorizationHeader({
    secretId,
    secretKey,
    timestamp,
    payload,
  });
  try {
    const response = await fetch(`https://${TENCENT_STS_HOST}`, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json; charset=utf-8',
        Host: TENCENT_STS_HOST,
        'X-TC-Action': TENCENT_STS_ACTION,
        'X-TC-Region': TENCENT_STS_REGION,
        'X-TC-Timestamp': String(timestamp),
        'X-TC-Version': TENCENT_STS_VERSION,
      },
      body: payload,
    });
    const json = (await response.json().catch(() => ({}))) as {
      Response?: {
        Error?: {
          Code?: string;
        };
      };
    };
    const errorCode = json.Response?.Error?.Code;
    if (!response.ok || errorCode) {
      return {
        ok: false,
        error: mapTencentValidationError({
          status: response.status,
          code: errorCode,
        }),
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: {
        code: 'retryable',
        reason: 'network_error',
      },
    };
  }
};
