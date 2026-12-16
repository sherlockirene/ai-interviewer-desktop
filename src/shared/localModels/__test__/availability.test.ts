/** 中文：资源身份、版本和运行库就绪均满足，才允许本地能力被选中。 */
import { expect, it } from 'vitest';
it('keeps independent local services unavailable until their exact resources and runtime are ready', async () => {
  const module = await import('../availability').catch(() => null);
  expect(module?.isLocalModelAvailable).toBeTypeOf('function');
  const reference = { modelId: 'second', version: 'v2' };
  const state = { prompted: true, models: [{ model: { id: 'first', version: 'v2' }, phase: 'ready' }, { model: { id: 'second', version: 'v1' }, phase: 'ready' }] };
  const available = (snapshot: unknown, runtimeReady = true) => module!.isLocalModelAvailable(reference, snapshot as never, runtimeReady);
  expect(available(state)).toBe(false);
  const ready = { prompted: true, models: [{ model: { id: 'second', version: 'v2' }, phase: 'ready' }] };
  expect(available(ready)).toBe(true);
  expect(available(ready, false)).toBe(false);
  expect(available({ prompted: true, models: [{ model: { id: 'second', version: 'v2' }, phase: 'paused' }] })).toBe(false);
});
