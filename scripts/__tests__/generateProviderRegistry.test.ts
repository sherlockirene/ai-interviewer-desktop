// tests for generateProviderRegistry script
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '../..');

vi.setConfig({ testTimeout: 30_000 });

const runRegistryScript = (
  scriptPath: string,
  env: Record<string, string>
): string =>
  execSync(`npx tsx "${scriptPath}"`, {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: 'pipe',
  });

describe('generateProviderRegistry', () => {
  let tmpDir: string;
  let providersDir: string;
  let registryFile: string;
  let sharedManifestFile: string;
  let scriptPath: string;

  beforeEach(() => {
    // Create temp directory structure
    tmpDir = mkdtempSync('/tmp/provider-test-');
    providersDir = join(tmpDir, 'src', 'lib', 'ai', 'providers');
    registryFile = join(providersDir, '__registry__', 'index.ts');
    sharedManifestFile = join(
      tmpDir,
      'src',
      'shared',
      'providers',
      'generatedPluggableManifests.ts'
    );
    scriptPath = join(PROJECT_ROOT, 'scripts', 'generateProviderRegistry.ts');

    // Create test provider directory
    mkdirSync(join(providersDir, 'test-provider'), { recursive: true });

    // Create minimal index.ts
    writeFileSync(
      join(providersDir, 'test-provider', 'index.ts'),
      `export const createProvider = () => ({ generateAnswer: async () => ({}) });
export const mapProviderError = () => ({ code: 'test', message: 'test' });`
    );

    // Create valid manifest.yaml with all required fields
    writeFileSync(
      join(providersDir, 'test-provider', 'manifest.yaml'),
      `domains:
  - ai
sourceCapabilities:
  byok: true
  server: false
runtimeDefaults:
  baseUrl: https://test.com
  model: test-model
requestPolicy:
  endpoint: /chat
  byokApiKeyRequired: true
  stream:
    supported: true
validationAdapter:
  validate:
    type: ai
  listModels:
    supported: true
    endpoint: /models
    queryParams:
      capabilities: [TG, TR, ME]
    pagination:
      pageParam: page_no
      pageSizeParam: page_size
      pageSize: 200
      totalPath: output.total
      pageSizePath: output.page_size
errorMapper:
  401: provider_not_configured
  403: permission_denied
  429: retryable
  default: provider_fatal
ui:
  displayName: Test Provider
  showInKeyInputList: true
  byokAdd:
    fields: [apiKey]
    validateType: ai
    fieldLabels:
      apiKey: API Key`
    );
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should generate registry with discovered providers', () => {
    // Run generation script with custom providers dir
    const env = {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
      SHARED_MANIFEST_OUTPUT_FILE: sharedManifestFile,
    };

    runRegistryScript(scriptPath, env);

    // Verify the generated file
    expect(existsSync(registryFile)).toBe(true);

    const content = readFileSync(registryFile, 'utf8');
    expect(content).toContain('AUTO-GENERATED FILE');
    expect(content).toContain('PROVIDER_MODULES');
    expect(content).toContain('PROVIDER_MANIFESTS');
    expect(content).toContain("export type BuiltinAiProviderId");
    expect(content).toContain('isBuiltinProviderId');
    expect(content).toContain('test-provider');
    expect(content).toContain('"pageParam":"page_no"');
    expect(content).toContain('"capabilities":["TG","TR","ME"]');

    const sharedContent = readFileSync(sharedManifestFile, 'utf8');
    expect(sharedContent).toContain('"pageParam": "page_no"');
    expect(sharedContent).toContain('"capabilities": [\n          "TG",\n          "TR",\n          "ME"');
  });

  it('should skip directories without index.ts', () => {
    // Create directory without index.ts
    mkdirSync(join(providersDir, 'no-index-provider'), { recursive: true });
    writeFileSync(
      join(providersDir, 'no-index-provider', 'manifest.yaml'),
      `domains:
  - ai
sourceCapabilities:
  byok: true
  server: false
runtimeDefaults:
  baseUrl: https://test.com
  model: test-model
requestPolicy:
  endpoint: /chat
  byokApiKeyRequired: true
  stream:
    supported: true
validationAdapter:
  validate:
    type: ai
errorMapper:
  401: provider_not_configured
  403: permission_denied
  429: retryable
  default: provider_fatal
ui:
  displayName: No Index Provider
  byokAdd:
    fields: [apiKey]
    validateType: ai`
    );

    // Run script - should not throw
    const result = runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
    });

    // Should have generated registry message
    expect(result).toContain('Generated registry');
    // Should include test-provider but not no-index-provider
    expect(result).toContain('test-provider');
    expect(result).not.toContain('no-index-provider');
  });

  it('registers a pure TTS manifest without creating an LLM module entry', () => {
    const providerId = 'voice-only';
    const providerDir = join(providersDir, providerId);
    mkdirSync(providerDir, { recursive: true });
    writeFileSync(
      join(providerDir, 'manifest.yaml'),
      `domains: [tts]
sourceCapabilities:
  byok: true
  server: false
runtimeDefaults:
  baseUrl: https://voice-only.example/v1
  model: speech-v1
requestPolicy:
  endpoint: /tts
  byokApiKeyRequired: true
  stream:
    supported: false
validationAdapter:
  validate:
    type: ai
  listModels:
    supported: true
    endpoint: /models
    modelResolver: openai
    modelCatalogResolver: openai
errorMapper:
  401: provider_not_configured
  403: permission_denied
  429: retryable
  default: provider_fatal
fallbackPolicy:
  retryable: true
  fallbackToDefault: false
ui:
  displayName: Voice Only
  byokAdd:
    fields: [apiKey]
    validateType: ai
ttsServices:
  - serviceId: speech
    displayName: Voice Only Speech
    sources: [byok]
    modelIdPattern: '^speech-v1$'
    fixedModel: speech-v1
    defaultVoiceId: neutral
    voices:
      - id: neutral
        label: Neutral
`
    );

    runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
      SHARED_MANIFEST_OUTPUT_FILE: sharedManifestFile,
    });

    const registry = readFileSync(registryFile, 'utf8');
    const sharedManifests = readFileSync(sharedManifestFile, 'utf8');

    expect(registry).toContain("'voice-only':");
    expect(registry).toContain("  'voice-only',");
    expect(registry).not.toContain("import * as voiceOnlyModule from '../voice-only'");
    expect(registry).not.toContain("  'voice-only': voiceOnlyModule,");
    expect(sharedManifests).toContain("id: 'voice-only'");
  });

  it('should generate correct TypeScript types', () => {
    // Run script
    runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
    });

    const content = readFileSync(registryFile, 'utf8');

    // Check type definitions
    expect(content).toMatch(/export type ProviderId = keyof typeof PROVIDER_MODULES/);
    expect(content).toMatch(/export type BuiltinAiProviderId =/);
    expect(content).toMatch(/export const BUILTIN_AI_PROVIDER_IDS: readonly BuiltinAiProviderId\[\]/);
    expect(content).toMatch(/export const isBuiltinProviderId = /);
  });

  it('should include manifest data in generated registry', () => {
    // Run script
    runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
    });

    const content = readFileSync(registryFile, 'utf8');

    // Check manifest data is included
    expect(content).toContain('PROVIDER_MANIFESTS');
    expect(content).toContain('test-provider');
    expect(content).toContain('Test Provider'); // displayName from manifest
  });

  it('generates shared manifests from the same YAML source', () => {
    runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
      SHARED_MANIFEST_OUTPUT_FILE: sharedManifestFile,
    });

    expect(existsSync(sharedManifestFile)).toBe(true);
    const content = readFileSync(sharedManifestFile, 'utf8');
    expect(content).toContain('PLUGGABLE_AI_PROVIDER_MANIFEST_LIST');
    expect(content).toContain("id: 'test-provider'");
    expect(content).toContain("default: () => 'provider_fatal'");
    expect(content).not.toContain('showInKeyInputList');
  });
});

describe('generateProviderRegistry - manifest validation', () => {
  let tmpDir: string;
  let providersDir: string;
  let scriptPath: string;
  let registryFile: string;

  beforeEach(() => {
    tmpDir = mkdtempSync('/tmp/provider-test-');
    providersDir = join(tmpDir, 'src', 'lib', 'ai', 'providers');
    registryFile = join(providersDir, '__registry__', 'index.ts');
    scriptPath = join(PROJECT_ROOT, 'scripts', 'generateProviderRegistry.ts');

    mkdirSync(join(providersDir, 'invalid-manifest'), { recursive: true });
    writeFileSync(
      join(providersDir, 'invalid-manifest', 'index.ts'),
      'export const createProvider = () => {};\nexport const mapProviderError = () => ({});'
    );
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should throw on invalid manifest.yaml schema', () => {
    // Write invalid manifest (invalid YAML syntax)
    writeFileSync(
      join(providersDir, 'invalid-manifest', 'manifest.yaml'),
      'invalid: yaml\n  content: [unclosed'
    );

    // Script should exit with error
    expect(() =>
      runRegistryScript(scriptPath, {
        PROVIDERS_DIR: providersDir,
        OUTPUT_FILE: registryFile,
      })
    ).toThrow();
  });

  it('should throw on missing required manifest fields', () => {
    // Write manifest missing required fields
    writeFileSync(
      join(providersDir, 'invalid-manifest', 'manifest.yaml'),
      'domains:\n  - ai\nsourceCapabilities:\n  byok: true'
      // Missing runtimeDefaults, requestPolicy, validationAdapter, errorMapper, ui
    );

    // Script should throw with validation error
    expect(() =>
      runRegistryScript(scriptPath, {
        PROVIDERS_DIR: providersDir,
        OUTPUT_FILE: registryFile,
      })
    ).toThrow();
  });
});

describe('generateProviderRegistry - edge cases', () => {
  let tmpDir: string;
  let providersDir: string;
  let scriptPath: string;
  let registryFile: string;

  beforeEach(() => {
    tmpDir = mkdtempSync('/tmp/provider-test-');
    providersDir = join(tmpDir, 'src', 'lib', 'ai', 'providers');
    registryFile = join(providersDir, '__registry__', 'index.ts');
    scriptPath = join(PROJECT_ROOT, 'scripts', 'generateProviderRegistry.ts');
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should handle empty providers directory', () => {
    // Ensure providers directory exists (it may not have been created by beforeEach)
    mkdirSync(providersDir, { recursive: true });

    // Run script with empty providers dir
    const result = runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
    });

    expect(result).toContain('Generated registry');
    expect(result).toMatch(/with \d+ providers?/);
  });

  it('should handle provider names with hyphens', () => {
    // Create provider with hyphenated name
    mkdirSync(join(providersDir, 'my-provider-name'), { recursive: true });
    writeFileSync(
      join(providersDir, 'my-provider-name', 'index.ts'),
      `export const createProvider = () => ({ generateAnswer: async () => ({}) });
export const mapProviderError = () => ({ code: 'test', message: 'test' });`
    );
    writeFileSync(
      join(providersDir, 'my-provider-name', 'manifest.yaml'),
      `domains:
  - ai
sourceCapabilities:
  byok: true
  server: false
runtimeDefaults:
  baseUrl: https://test.com
  model: test-model
requestPolicy:
  endpoint: /chat
  byokApiKeyRequired: true
  stream:
    supported: true
validationAdapter:
  validate:
    type: ai
errorMapper:
  401: provider_not_configured
  403: permission_denied
  429: retryable
  default: provider_fatal
ui:
  displayName: My Provider
  byokAdd:
    fields: [apiKey]
    fieldLabels:
      apiKey: API Key
    validateType: ai`
    );

    // Should not throw
    expect(() =>
      runRegistryScript(scriptPath, {
        PROVIDERS_DIR: providersDir,
        OUTPUT_FILE: registryFile,
      })
    ).not.toThrow();

    // Verify registry was generated
    const content = readFileSync(registryFile, 'utf8');
    expect(content).toContain('my-provider-name');
    expect(content).toContain('myProviderName'); // camelCase version
  });

  it('should skip hidden directories', () => {
    // Create valid test provider
    mkdirSync(join(providersDir, 'valid-provider'), { recursive: true });
    writeFileSync(
      join(providersDir, 'valid-provider', 'index.ts'),
      'export const createProvider = () => {};\nexport const mapProviderError = () => ({});'
    );
    writeFileSync(
      join(providersDir, 'valid-provider', 'manifest.yaml'),
      `domains:
  - ai
sourceCapabilities:
  byok: true
  server: false
runtimeDefaults:
  baseUrl: https://test.com
  model: test-model
requestPolicy:
  endpoint: /chat
  byokApiKeyRequired: true
  stream:
    supported: true
validationAdapter:
  validate:
    type: ai
errorMapper:
  401: provider_not_configured
  403: permission_denied
  429: retryable
  default: provider_fatal
ui:
  displayName: Valid Provider
  byokAdd:
    fields: [apiKey]
    validateType: ai`
    );

    // Create hidden directory
    mkdirSync(join(providersDir, '.hidden'), { recursive: true });
    writeFileSync(
      join(providersDir, '.hidden', 'index.ts'),
      'export const createProvider = () => {};'
    );

    // Run script
    const result = runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
    });

    // Should not include hidden directory
    expect(result).not.toContain('.hidden');
    // But should include valid provider
    expect(result).toContain('valid-provider');
  });

  it('should skip underscore prefixed directories', () => {
    // Create valid test provider
    mkdirSync(join(providersDir, 'valid-provider2'), { recursive: true });
    writeFileSync(
      join(providersDir, 'valid-provider2', 'index.ts'),
      'export const createProvider = () => {};\nexport const mapProviderError = () => ({});'
    );
    writeFileSync(
      join(providersDir, 'valid-provider2', 'manifest.yaml'),
      `domains:
  - ai
sourceCapabilities:
  byok: true
  server: false
runtimeDefaults:
  baseUrl: https://test.com
  model: test-model
requestPolicy:
  endpoint: /chat
  byokApiKeyRequired: true
  stream:
    supported: true
validationAdapter:
  validate:
    type: ai
errorMapper:
  401: provider_not_configured
  403: permission_denied
  429: retryable
  default: provider_fatal
ui:
  displayName: Valid Provider 2
  byokAdd:
    fields: [apiKey]
    validateType: ai`
    );

    // Create underscore prefixed directory
    mkdirSync(join(providersDir, '_private'), { recursive: true });
    writeFileSync(
      join(providersDir, '_private', 'index.ts'),
      'export const createProvider = () => {};'
    );

    // Run script
    const result = runRegistryScript(scriptPath, {
      PROVIDERS_DIR: providersDir,
      OUTPUT_FILE: registryFile,
    });

    // Should not include underscore prefixed directory
    expect(result).not.toContain('_private');
    // But should include valid provider
    expect(result).toContain('valid-provider');
  });
});
