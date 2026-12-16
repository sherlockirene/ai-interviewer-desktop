// Builtin AI provider manifest aggregation entry.
import type { BuiltinAiProviderManifest } from '../types';
import { PLUGGABLE_AI_PROVIDER_MANIFEST_LIST } from '../generatedPluggableManifests';

/** 所有内置 Provider 的 manifest 均由各 Provider 目录中的 YAML 生成。 */
export const BUILTIN_AI_PROVIDER_MANIFEST_LIST: readonly BuiltinAiProviderManifest[] =
  PLUGGABLE_AI_PROVIDER_MANIFEST_LIST;
