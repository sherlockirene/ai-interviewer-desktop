// 中文：按当前连接身份隔离长期记忆探测对能力卡片的实时投影。
export function resolveCapabilityLiveIssue(
  card: {
    domain: string;
    providerId: string;
    source: string;
    credentialId: string;
    secretsProfileId: string;
    modelId: string;
  },
  target: {
    providerId: string;
    source: string;
    credentialId: string;
    secretsProfileId: string;
    modelId: string;
  },
  probe: string
): 'service_unavailable' | 'model_missing' | undefined {
  if (
    card.providerId !== 'ollama' ||
    target.providerId !== card.providerId ||
    card.source !== 'byok' ||
    target.source !== card.source ||
    !card.credentialId ||
    card.credentialId !== target.credentialId ||
    !card.secretsProfileId ||
    card.secretsProfileId !== target.secretsProfileId
  )
    return undefined;
  if (
    probe === 'service_unavailable' &&
    (card.domain === 'ai' || card.domain === 'embedding')
  )
    return probe;
  if (
    probe === 'model_missing' &&
    card.domain === 'embedding' &&
    card.modelId === target.modelId
  )
    return probe;
  return undefined;
}
