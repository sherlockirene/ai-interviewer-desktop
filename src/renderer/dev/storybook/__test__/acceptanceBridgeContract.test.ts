// 中文：正式接口组的每个方法都必须登记，且实际桥接方法不能与策略漂移。
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createKnowledgeImportChunks } from 'shared/documents/knowledgeImportChunks';
import type {
  KnowledgeImportJob,
  KnowledgeImportStorage,
} from 'shared/documents/knowledgeImportTypes';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import * as contract from '../acceptanceBridgeContract';
import { installFullApplicationAcceptanceRuntime } from '../fullApplicationAcceptanceRuntime';

describe('组内接口策略', () => {
  it('正式账户采购接口在完整应用验收故事中不可用', () => {
    expect(
      Reflect.get(contract.ACCEPTANCE_BOUNDARY_POLICY, 'billing')
    ).toBe('unavailable');
  });

  it('TTS 逐方法适配内存资源与音频，不调用真实网络或设备', async () => {
    const policy = Reflect.get(contract.ACCEPTANCE_METHOD_POLICY, 'tts');
    expect(policy).toEqual({ getLocalStatus: 'adapted', synthesize: 'adapted', cancel: 'adapted', dispose: 'adapted' });
    const cleanup = await installFullApplicationAcceptanceRuntime(window, { scenario: 'normal' });
    try {
      expect(await window.App.tts.getLocalStatus()).toEqual({ ready: true, resourceVersion: 'v1.1-zh-fp32' });
    } finally { cleanup(); }
  });
  it('订阅账户验收使用隔离内存方案、状态与外链桥', async () => {
    expect(
      Reflect.get(contract.ACCEPTANCE_BOUNDARY_POLICY, 'alipaySubscription')
    ).toBe('adapted');
    expect(
      Reflect.get(contract.ACCEPTANCE_METHOD_POLICY, 'alipaySubscription')
    ).toEqual({
      listPlans: 'adapted',
      getMine: 'adapted',
      createCheckout: 'adapted',
      createUpgrade: 'adapted',
      cancelAtPeriodEnd: 'adapted',
    });
    expect(Reflect.get(contract.ACCEPTANCE_BOUNDARY_POLICY, 'external')).toBe(
      'adapted'
    );
    expect(Reflect.get(contract.ACCEPTANCE_METHOD_POLICY, 'external')).toEqual({
      openExternal: 'adapted',
    });
    // 中文：订阅页面仅由验收内存桥模拟，资质取得前自动续费暂不投入正式业务。
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'account-subscription',
    });
    const request = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected network'));
    try {
      await window.App.external.openExternal('https://storybook.invalid/checkout');
      expect(request).not.toHaveBeenCalled();
    } finally {
      request.mockRestore();
      cleanup();
    }
  });
  it('桥接只包含登记为适配的方法，每个适配方法必须实现', async () => {
    const policies = Reflect.get(contract, 'ACCEPTANCE_METHOD_POLICY');
    expect(policies).toBeDefined();
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {scenario:'replay-empty'});
    try {
      for (const [group, policy] of Object.entries(policies as Record<string, Record<string,string>>)) {
        const bridge = Reflect.get(window.App, group);
        if (!bridge) { expect(group).toBe('ocr'); continue; }
        const expected = Object.entries(policy).filter(([,status]) => status === 'adapted').map(([name]) => name).sort();
        expect(Object.keys(bridge).sort(), group).toEqual(expected);
      }
    } finally { cleanup(); }
  });

  it('知识导入存档使用隔离内存桥并执行 CAS 与 ready 确认门禁', async () => {
    expect(
      Reflect.get(contract.ACCEPTANCE_BOUNDARY_POLICY, 'knowledgeImports')
    ).toBe('adapted');
    expect(
      Reflect.get(contract.ACCEPTANCE_METHOD_POLICY, 'knowledgeImports')
    ).toEqual({
      restoreContext: 'unavailable',
      create: 'adapted',
      get: 'adapted',
      list: 'adapted',
      save: 'adapted',
      updateProgress: 'adapted',
      remove: 'adapted',
    });
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'normal',
    });
    try {
      const storage = Reflect.get(window.App, 'knowledgeImports') as
        | KnowledgeImportStorage
        | undefined;
      expect(storage).toBeDefined();
      if (!storage) return;
      expect(await storage.list()).toEqual([]);

      const input = knowledgePrepareFixture();
      const chunks = createKnowledgeImportChunks({
        ...input,
        maxChunkCharacters: input.embedding.maxChunkCharacters,
      });
      const job: KnowledgeImportJob = {
        ...input,
        documentVersion: input.document.id,
        acceptedPartial: false,
        chunks,
        status: 'awaiting_confirmation',
        revision: 0,
        createdAt: 1,
        updatedAt: 1,
      };
      const created = await storage.create(job);

      await expect(
        storage.save({ ...created, status: 'ready' }, created.revision)
      ).rejects.toThrow('knowledge_import_unconfirmed');
      const saved = await storage.save(
        { ...created, status: 'cancelled' },
        created.revision
      );
      expect(saved.revision).toBe(created.revision + 1);
      await expect(
        storage.save({ ...created, status: 'failed' }, created.revision)
      ).rejects.toThrow('knowledge_import_conflict');
    } finally {
      cleanup();
    }
  });

  it('验收 OCR 桥明确适配取消方法，未启动请求时返回 false', async () => {
    expect(
      Reflect.get(
        Reflect.get(contract.ACCEPTANCE_METHOD_POLICY, 'ocr'),
        'cancelRecognition'
      )
    ).toBe('adapted');
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'ocr-failure',
    });
    try {
      const ocr = window.App.ocr;
      expect(ocr?.cancelRecognition).toBeTypeOf('function');
      await expect(ocr?.cancelRecognition('storybook-no-active-request')).resolves.toBe(false);
    } finally {
      cleanup();
    }
  });

  it('验收 AI 桥明确适配 Embedding 取消，未启动请求时返回 false', async () => {
    expect(
      Reflect.get(
        Reflect.get(contract.ACCEPTANCE_METHOD_POLICY, 'ai'),
        'cancelEmbedding'
      )
    ).toBe('adapted');
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'normal',
    });
    try {
      const cancelEmbedding = Reflect.get(window.App.ai, 'cancelEmbedding');
      expect(cancelEmbedding).toBeTypeOf('function');
      await expect(
        cancelEmbedding('storybook-no-active-request')
      ).resolves.toBe(false);
    } finally {
      cleanup();
    }
  });
});
