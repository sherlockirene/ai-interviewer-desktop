/** 中文：公共 Hook 只负责装配，目录 IO、能力合并与 Server 轮询归属独立职责。 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
it('keeps catalog IO and capability mutation out of the public orchestrator', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/renderer/features/settings/hooks/validation/useProviderValidation.ts'), 'utf8');
  expect(source).not.toContain('validationFacade.listProviderModels(');
  expect(source).not.toContain('mergeModelCapabilityForSource(');
  expect(source).not.toContain('publishModelCatalogProbe(');
  expect(source).not.toContain('replaceProviderModelCatalogs(');
});
