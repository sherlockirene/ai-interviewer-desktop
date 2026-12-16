import type {
  EmbeddingProviderId,
  ProviderSource,
} from 'renderer/store/settings/useSettingsStore';
// Unified provider domain model for settings capability cards.
import type { AiProviderId } from 'shared/ai/types';
import type { OcrProviderId } from 'shared/ocr/capabilityRoute';
import type { SttProviderId } from 'shared/stt/types';
import { DOMAIN_PROVIDER_IDS } from './providerDomainRegistry';

export type CapabilityDomain = 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';

export type CapabilityProviderIdByDomain = {
  ai: AiProviderId;
  embedding: EmbeddingProviderId;
  stt: SttProviderId;
  tts: string;
  ocr: OcrProviderId;
};

export type CapabilityProviderId =
  CapabilityProviderIdByDomain[keyof CapabilityProviderIdByDomain];

export type ProviderCapabilities = {
  byok: boolean;
  server: boolean;
};

export type ProviderOrigin = ProviderSource | null;

export type ProviderCatalogEntry<Domain extends CapabilityDomain> = {
  domain: Domain;
  providerId: CapabilityProviderIdByDomain[Domain];
  capabilities: ProviderCapabilities;
  origin: ProviderOrigin;
  lastValidatedAt: number | null;
  modelOptions: string[];
  selectedModel: string;
  errors: string | null;
};

export type DomainProviderSets = {
  ai: string[];
  embedding: string[];
  stt: string[];
  tts: string[];
  ocr: string[];
};

export const EMPTY_DOMAIN_PROVIDER_SETS: DomainProviderSets = {
  ai: [],
  embedding: [],
  stt: [],
  tts: [],
  ocr: [],
};

export const isAiProviderId = (value: string): value is AiProviderId =>
  (DOMAIN_PROVIDER_IDS.ai as readonly string[]).includes(value);

export const isEmbeddingProviderId = (
  value: string
): value is EmbeddingProviderId =>
  (DOMAIN_PROVIDER_IDS.embedding as readonly string[]).includes(value);

export const isSttProviderId = (value: string): value is SttProviderId =>
  (DOMAIN_PROVIDER_IDS.stt as readonly string[]).includes(value);

export const isOcrProviderId = (value: string): value is OcrProviderId =>
  (DOMAIN_PROVIDER_IDS.ocr as readonly string[]).includes(value);

export const isTtsProviderId = (value: string): boolean =>
  (DOMAIN_PROVIDER_IDS.tts as readonly string[]).includes(value);

const dedupe = <T extends string>(value: T[]): T[] =>
  Array.from(new Set(value));

export const normalizeDomainProviderSets = (
  input?: Partial<Record<CapabilityDomain, string[]>> | null
): DomainProviderSets => {
  if (!input) {
    return { ...EMPTY_DOMAIN_PROVIDER_SETS };
  }
  const ai = (input.ai ?? []).filter(isAiProviderId);
  const embedding = (input.embedding ?? []).filter(isEmbeddingProviderId);
  const stt = (input.stt ?? []).filter(isSttProviderId);
  const ocr = (input.ocr ?? []).filter(isOcrProviderId);
  return {
    ai: dedupe(ai),
    embedding: dedupe(embedding),
    stt: dedupe(stt),
    tts: dedupe((input.tts ?? []).filter(isTtsProviderId)),
    ocr: dedupe(ocr),
  };
};
