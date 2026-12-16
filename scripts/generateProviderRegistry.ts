// scripts/generateProviderRegistry.ts
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { ManifestSchema } from './manifestSchema';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROVIDERS_DIR =
  process.env.PROVIDERS_DIR || join(__dirname, '../src/lib/ai/providers');
const OUTPUT_FILE =
  process.env.OUTPUT_FILE || join(PROVIDERS_DIR, '__registry__/index.ts');
const SHARED_MANIFEST_OUTPUT_FILE =
  process.env.SHARED_MANIFEST_OUTPUT_FILE ||
  join(__dirname, '../src/shared/providers/generatedPluggableManifests.ts');
const SHOULD_WRITE_SHARED_MANIFEST =
  !!process.env.SHARED_MANIFEST_OUTPUT_FILE || !process.env.OUTPUT_FILE;

/** 中文：解析 Provider 内部音色目录，并拒绝越界路径。 */
export const resolveVoiceCatalogPath = (
  providersDirectory: string,
  providerPath: string,
  voicesFile: string
): string => {
  const voicePath = resolve(providerPath, voicesFile);
  const relativePath = relative(providersDirectory, voicePath);
  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath) ||
    !voicePath.endsWith('.yaml')
  ) {
    throw new Error('voice_catalog_path_invalid');
  }
  return voicePath;
};

/** 保持现有设置页 Provider 顺序，避免生成器切换后改变用户看到的顺序。 */
const PROVIDER_ORDER = [
  'openai',
  'deepseek',
  'claude',
  'ollama',
  'volcengine',
  'aliyun',
  'aliyun-mock',
  'openai-mock',
  'volcengine-mock',
  'claude-mock',
] as const;

interface ProviderEntry {
  /** Provider 目录名，也是运行时稳定标识。 */
  id: string;
  /** 生成代码中引用的 Provider 模块路径。 */
  path: string;
  /** 当前目录是否存在通过校验的 manifest。 */
  hasManifest: boolean;
  /** 中文：目录是否包含供 LLM Registry 动态装载的协议模块。 */
  hasRuntimeModule: boolean;
  /** 从 manifest.yaml 读取并校验后的声明。 */
  manifest?: unknown;
}

function validateProviderId(id: string): void {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) {
    throw new Error(
      `Invalid provider ID "${id}". Must start with lowercase letter, contain only lowercase letters, numbers, and hyphens.`
    );
  }
}

function scanProviders(): ProviderEntry[] {
  const entries: ProviderEntry[] = [];
  const items = readdirSync(PROVIDERS_DIR, { withFileTypes: true });
  const seenIds = new Set<string>();

  for (const item of items) {
    if (!item.isDirectory()) continue;
    if (item.name.startsWith('_')) continue;
    if (item.name.startsWith('.')) continue;

    validateProviderId(item.name);

    if (seenIds.has(item.name)) {
      throw new Error(`Duplicate provider ID: ${item.name}`);
    }
    seenIds.add(item.name);

    const providerPath = join(PROVIDERS_DIR, item.name);
    const indexPath = join(providerPath, 'index.ts');
    const hasRuntimeModule = existsSync(indexPath);

    const manifestPath = join(providerPath, 'manifest.yaml');
    let manifest: unknown | undefined;

    if (existsSync(manifestPath)) {
      const content = readFileSync(manifestPath, 'utf8');
      try {
        const parsed = YAML.parse(content);
        // 中文：静态音色目录可跨协议兼容的 Provider 复用，生成后运行时只读元数据。
        for (const service of parsed.ttsServices ?? []) {
          if (typeof service.voicesFile !== 'string') continue;
          const voicePath = resolveVoiceCatalogPath(
            PROVIDERS_DIR,
            providerPath,
            service.voicesFile
          );
          service.voices = YAML.parse(readFileSync(voicePath, 'utf8'));
        }
        manifest = ManifestSchema.parse(parsed);
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        throw new Error(
          `Invalid manifest.yaml for provider "${item.name}": ${message}`
        );
      }
    }

    const manifestDomains =
      typeof manifest === 'object' &&
      manifest !== null &&
      'domains' in manifest &&
      Array.isArray(manifest.domains)
        ? manifest.domains
        : [];
    const hasAiDomain = manifestDomains.includes('ai');

    // 中文：纯能力 Manifest 可不带 LLM 模块；AI 域仍要求协议实现模块。
    if (!hasRuntimeModule && (!manifest || hasAiDomain)) {
      console.warn(`⚠️  Skipping ${item.name}: missing index.ts`);
      continue;
    }

    entries.push({
      id: item.name,
      path: `../${item.name}`,
      hasManifest: !!manifest,
      hasRuntimeModule,
      manifest,
    });
  }

  return entries;
}

function toCamelCase(str: string): string {
  return str.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

const sortProviderEntries = (
  /** 扫描到的 Provider 目录条目。 */
  entries: ProviderEntry[]
): ProviderEntry[] => {
  const order = new Map(PROVIDER_ORDER.map((id, index) => [id, index]));
  return [...entries].sort((left, right) => {
    const leftOrder = order.get(left.id) ?? Number.MAX_SAFE_INTEGER;
    const rightOrder = order.get(right.id) ?? Number.MAX_SAFE_INTEGER;
    return leftOrder - rightOrder || left.id.localeCompare(right.id);
  });
};

function generateRegistry(
  /** 中文：按稳定顺序校验并生成代码的 Provider Manifest 条目。 */
  entries: ProviderEntry[]
): string {
  const moduleEntries = entries.filter(entry => entry.hasRuntimeModule);
  const imports = moduleEntries
    .map(e => `import * as ${toCamelCase(e.id)}Module from '${e.path}';`)
    .join('\n');

  const manifestData = entries
    .filter(e => e.manifest)
    .map(e => `  '${e.id}': ${JSON.stringify(e.manifest)},`)
    .join('\n');

  const typeUnion = entries.map(e => `  | '${e.id}'`).join('\n');

  return `// AUTO-GENERATED FILE - DO NOT EDIT
// Generated by scripts/generateProviderRegistry.ts
// This file is regenerated on every build

${imports}

// Manifest data (for build-time access)
export const PROVIDER_MANIFESTS: Record<string, unknown> = {
${manifestData}
};

// Module loaders (for runtime access)
export const PROVIDER_MODULES = {
${moduleEntries.map(e => `  '${e.id}': ${toCamelCase(e.id)}Module,`).join('\n')}
} as const;

export type ProviderId = keyof typeof PROVIDER_MODULES;

export type BuiltinAiProviderId =
${typeUnion};

export const BUILTIN_AI_PROVIDER_IDS: readonly BuiltinAiProviderId[] = [
${entries.map(e => `  '${e.id}',`).join('\n')}
] as const;

export const PROVIDER_ID_SET = new Set<string>(BUILTIN_AI_PROVIDER_IDS);

export const isBuiltinProviderId = (value: unknown): value is BuiltinAiProviderId =>
  typeof value === 'string' && PROVIDER_ID_SET.has(value);
`;
}

function generateSharedManifestRegistry(
  /** 中文：用于生成共享设置与能力目录的 Provider 声明条目。 */
  entries: ProviderEntry[]
): string {
  const manifests = entries
    .filter(
      (entry): entry is ProviderEntry & { manifest: Record<string, unknown> } =>
        !!entry.manifest && typeof entry.manifest === 'object'
    )
    .map(entry => {
      const { errorMapper, ...manifest } = entry.manifest;
      const errors = errorMapper as Record<string, string>;
      return `  {
    ...${JSON.stringify(manifest, null, 2)},
    id: '${entry.id}',
    errorMapper: {
      401: '${errors['401']}',
      403: '${errors['403']}',
      429: '${errors['429']}',
      default: () => '${errors.default}',
    },
  },`;
    })
    .join('\n');

  return `// AUTO-GENERATED FILE - DO NOT EDIT
// Generated from provider manifest.yaml files by scripts/generateProviderRegistry.ts
import type { BuiltinAiProviderManifest } from './types';

/** 可插拔 Provider 的共享声明，和运行时注册表来自同一份 YAML。 */
export const PLUGGABLE_AI_PROVIDER_MANIFEST_LIST = [
${manifests}
] as unknown as readonly BuiltinAiProviderManifest[];
`;
}

// 执行生成
const entries = sortProviderEntries(scanProviders());
const code = generateRegistry(entries);

// 确保输出目录存在
mkdirSync(dirname(OUTPUT_FILE), { recursive: true });
writeFileSync(OUTPUT_FILE, code);
if (SHOULD_WRITE_SHARED_MANIFEST) {
  mkdirSync(dirname(SHARED_MANIFEST_OUTPUT_FILE), { recursive: true });
  writeFileSync(
    SHARED_MANIFEST_OUTPUT_FILE,
    generateSharedManifestRegistry(entries)
  );
}

console.log(`✓ Generated registry with ${entries.length} providers:`);
for (const e of entries) {
  console.log(`  - ${e.id}`);
}
