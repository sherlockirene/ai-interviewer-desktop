import { openCapabilityMenu } from './capabilityCardMenu.fixture';
// Core UI rendering tests for SettingsProviderSection.
// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  renderSection,
  afterEachCleanup,
} from './SettingsProviderSection.fixtures';
import {
  createCapabilityBindingId,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';

afterEachCleanup();

const createTencentSttBinding = (
  /** 中文：Tencent 下需要展示的具体 STT Service。 */
  serviceId: 'tencent-sentence' | 'tencent-realtime',
  /** 中文：本次 UI 夹具使用的能力来源。 */
  source: 'byok' | 'server',
  /** 中文：BYOK 夹具使用的凭据 ID；Server 不需要。 */
  credentialId = 'account-a'
): CapabilityBinding => ({
  /** 中文：由能力域、Provider、Service、来源和凭据生成稳定绑定 ID。 */
  bindingId: createCapabilityBindingId({
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId,
    source,
    ...(source === 'byok'
      ? { secretsProfileId: 'profile-a', credentialId }
      : {}),
  }),
  /** 中文：绑定属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：绑定所属 Provider。 */
  providerId: 'tencent-asr',
  /** 中文：绑定所属具体 Service。 */
  serviceId,
  /** 中文：绑定使用的能力来源。 */
  source,
  ...(source === 'byok'
    ? { secretsProfileId: 'profile-a', credentialId }
    : {}),
  /** 中文：测试夹具模拟设置验证已经通过。 */
  validation: 'valid',
});

describe('SettingsProviderSection', () => {
  it('没有正式 STT Binding 时不渲染 Provider 级兼容卡片', () => {
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      /** 中文：移除最后一条 BYOK Binding 后，旧 Provider 镜像不能复活卡片。 */
      sttCapabilityBindings: [],
    } as never);

    expect(
      container.querySelector('[data-stt-provider-id="tencent-asr"]')
    ).toBeNull();
  });

  it('正式有效 Binding 是 STT 卡片唯一可用性来源，不被旧来源摘要隐藏', () => {
    const binding = createTencentSttBinding('tencent-sentence', 'byok');
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [binding],
      /** 中文：模拟旧来源摘要尚未同步；正式 Binding 仍然必须可见。 */
    } as never);

    expect(
      container.querySelector('[data-stt-service-id="tencent-sentence"]')
    ).not.toBeNull();
  });

  it('BYOK STT 卡片通过共用入口编辑其精确凭据档案', async () => {
    const onByokCredentialEdit = vi.fn().mockResolvedValue(true);
    const binding = createTencentSttBinding(
      'tencent-realtime',
      'byok',
      'account-a'
    );
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [binding],
      byokCredentialSummariesByProvider: {
        'tencent-asr': [
          {
            credentialId: 'account-a',
            label: 'Account A',
            displayMask: '****a',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
      onByokCredentialEdit,
    } as never);
    const card = container.querySelector(
      '[data-stt-service-id="tencent-realtime"]'
    );
    const editButton = card?.querySelector<HTMLButtonElement>(
      '[data-testid="byok-credential-edit"]'
    );

    expect(editButton).toBeTruthy();
    await act(async () => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onByokCredentialEdit).toHaveBeenCalledWith({
      domain: 'stt',
      providerId: 'tencent-asr',
      secretsProfileId: 'profile-a',
      credentialId: 'account-a',
      displayName: 'Account A',
    });
    expect(document.body.querySelector('[data-testid="byok-credential-dialog"]'))
      .not.toBeNull();
  });

  it('只把用户别名回填到编辑表单，不把脱敏摘要当成凭据名称保存', async () => {
    const onByokCredentialEdit = vi.fn().mockResolvedValue(true);
    const binding = createTencentSttBinding(
      'tencent-realtime',
      'byok',
      'account-a'
    );
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [binding],
      byokCredentialSummariesByProvider: {
        'tencent-asr': [
          {
            credentialId: 'account-a',
            displayMask: '****a123',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
      onByokCredentialEdit,
    } as never);
    const editButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="byok-credential-edit"]'
    );

    await act(async () => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('****a123');
    expect(onByokCredentialEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        credentialId: 'account-a',
        displayName: undefined,
      })
    );
  });

  it('腾讯密钥默认遮蔽，并允许用户主动显示正在编辑的 SecretKey', () => {
    const { container } = renderSection({
      byokAddProvider: 'tencent-asr',
      byokAddFieldValues: {
        'tencent.appId': 'app-a',
        'tencent.secretId': 'id-a',
        'tencent.secretKey': 'key-a',
      },
    } as never);
    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="byok-add-toggle"]'
    );
    act(() => {
      toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const secretKey = container.querySelector<HTMLInputElement>(
      '[data-testid="byok-field-tencent-secretKey"]'
    );
    const secretId = container.querySelector<HTMLInputElement>(
      '[data-testid="byok-field-tencent-secretId"]'
    );
    const revealButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="byok-secret-toggle-secretKey"]'
    );

    expect(secretKey?.type).toBe('password');
    expect(secretId?.type).toBe('password');
    expect(revealButton).toBeTruthy();
    act(() => {
      revealButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(secretKey?.type).toBe('text');
    expect(secretId?.type).toBe('password');
  });

  it('renders the development STT mock with a non-empty capability name', () => {
    const { container } = renderSection({
      sttAvailableProviders: ['aliyun-stt-mock' as never],
      sttCapabilityBindings: [
        {
          /** 中文：开发 Mock 只有一个 Server 长连接 Service。 */
          bindingId: 'stt:aliyun-stt-mock:aliyun-streaming-mock:server::',
          domain: 'stt',
          providerId: 'aliyun-stt-mock',
          serviceId: 'aliyun-streaming-mock',
          source: 'server',
          validation: 'valid',
        },
      ],
      sttLastValidatedAt: {
        'aliyun-stt-mock': null,
      } as never,
    });

    const card = container.querySelector(
      '[data-stt-provider-id="aliyun-stt-mock"]'
    );
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain('DashScope STT Mock');
    expect(card?.textContent).not.toContain('undefined');
  });

  it('renders Tencent service capability cards and reports the selected service', () => {
    const onSttServiceChange = vi.fn();
    const sentenceByokBinding = createTencentSttBinding(
      'tencent-sentence',
      'byok'
    );
    const realtimeByokBinding = createTencentSttBinding(
      'tencent-realtime',
      'byok'
    );
    const sentenceServerBinding = createTencentSttBinding(
      'tencent-sentence',
      'server'
    );
    const realtimeServerBinding = createTencentSttBinding(
      'tencent-realtime',
      'server'
    );
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [
        sentenceByokBinding,
        realtimeByokBinding,
        sentenceServerBinding,
        realtimeServerBinding,
      ],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: realtimeByokBinding.bindingId,
      },
      // 中文：测试先验证设置页能展示两个 Service，再验证点击只回传路由选择。
      onSttServiceChange,
    } as never);

    expect(
      container.querySelectorAll('[data-stt-provider-id="tencent-asr"]')
    ).toHaveLength(2);
    expect(
      container.querySelectorAll('[data-stt-service-id]')
    ).toHaveLength(2);
    const realtimeCard = container.querySelector(
      '[data-stt-service-id="tencent-realtime"]'
    );
    const sentenceCard = container.querySelector(
      '[data-stt-service-id="tencent-sentence"]'
    );
    expect(realtimeCard?.textContent).toContain('持续识别');
    expect(sentenceCard?.textContent).toContain('一句话识别');
    expect(realtimeCard?.textContent).toContain('BYOK');
    expect(realtimeCard?.textContent).toContain('Server');
    expect(sentenceCard?.textContent).toContain('BYOK');
    expect(sentenceCard?.textContent).toContain('Server');
    expect(sentenceCard?.textContent).not.toContain(
      'billed per request on Server'
    );
    expect(realtimeCard?.textContent).not.toContain(
      'billed by session duration on Server'
    );

    act(() => {
      realtimeCard
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSttServiceChange).toHaveBeenCalledWith(
      'tencent-asr',
      'tencent-realtime',
      'byok',
      realtimeByokBinding.bindingId
    );

    act(() => {
      sentenceCard
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSttServiceChange).toHaveBeenLastCalledWith(
      'tencent-asr',
      'tencent-sentence',
      'byok',
      sentenceByokBinding.bindingId
    );

    const serverBadge = Array.from(
      realtimeCard?.querySelectorAll('button') ?? []
    ).find(button => button.textContent?.trim() === 'Server');
    expect(serverBadge).toBeTruthy();

    act(() => {
      serverBadge?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSttServiceChange).toHaveBeenLastCalledWith(
      'tencent-asr',
      'tencent-realtime',
      'server',
      realtimeServerBinding.bindingId
    );
  });

  it('uses the exact capability binding when rendering a STT card', () => {
    const onSttServiceChange = vi.fn();
    const binding = {
      /** 中文：UI 测试用的已验证 Tencent 一句话 BYOK 绑定。 */
      bindingId: createCapabilityBindingId({
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'profile-a',
        credentialId: 'account-a',
      }),
      domain: 'stt' as const,
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok' as const,
      secretsProfileId: 'profile-a',
      credentialId: 'account-a',
      validation: 'valid' as const,
    };
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [binding],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: binding.bindingId,
      },
      onSttServiceChange,
    } as never);

    const card = Array.from(
      container.querySelectorAll('[data-stt-service-id="tencent-sentence"]')
    ).find(
      candidate => candidate.getAttribute('data-stt-binding-id') === binding.bindingId
    );
    expect(card).not.toBeNull();
    act(() => {
      card
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSttServiceChange).toHaveBeenCalledWith(
      'tencent-asr',
      'tencent-sentence',
      'byok',
      binding.bindingId
    );
  });

  it('renders separate cards for multiple BYOK credential profiles of one Service', () => {
    const onSttServiceChange = vi.fn();
    const bindings = ['account-a', 'account-b'].map(credentialId => ({
      /** 中文：同一 Service 的不同凭据必须保持独立卡片和独立 Binding。 */
      bindingId: createCapabilityBindingId({
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'profile-a',
        credentialId,
      }),
      domain: 'stt' as const,
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok' as const,
      secretsProfileId: 'profile-a',
      credentialId,
      validation: 'valid' as const,
    }));
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: bindings,
      byokCredentialSummariesByProvider: {
        'tencent-asr': [
          {
            credentialId: 'account-a',
            label: '腾讯账号 A',
            displayMask: '****a',
            createdAt: 1,
            updatedAt: 1,
          },
          {
            credentialId: 'account-b',
            label: '腾讯账号 B',
            displayMask: '****b',
            createdAt: 2,
            updatedAt: 2,
          },
        ],
      },
      onSttServiceChange,
    } as never);

    const cards = container.querySelectorAll(
      '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-sentence"]'
    );
    expect(cards).toHaveLength(2);
    expect(container.textContent).toContain('腾讯账号 A');
    expect(container.textContent).toContain('腾讯账号 B');
    act(() => {
      cards[1]
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSttServiceChange).toHaveBeenCalledWith(
      'tencent-asr',
      'tencent-sentence',
      'byok',
      bindings[1].bindingId
    );
  });

  it('renders one card when bindings share the same frozen credential identity', () => {
    const sameBinding = createTencentSttBinding(
      'tencent-sentence',
      'byok',
      'default'
    );
    const duplicateBinding = { ...sameBinding };
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [sameBinding, duplicateBinding],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: sameBinding.bindingId,
      },
      byokCredentialSummariesByProvider: {
        'tencent-asr': [
          {
            credentialId: 'default',
            label: 'tencent-asr',
            displayMask: '****default',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
    } as never);

    const cards = container.querySelectorAll(
      '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-sentence"]'
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]?.textContent).toContain('BYOK');
    expect(cards[0]?.textContent).not.toContain('byok:tencent-asr:default');
    expect(
      cards[0]
        ?.getAttribute('data-selected')
    ).toBe('true');
  });

  it('merges one BYOK and one Server binding into one Service card with source switching', () => {
    const onSttServiceChange = vi.fn();
    const byokBinding = {
      /** 中文：同一 Service 的用户凭据绑定。 */
      bindingId: createCapabilityBindingId({
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'profile-a',
        credentialId: 'account-a',
      }),
      domain: 'stt' as const,
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok' as const,
      secretsProfileId: 'profile-a',
      credentialId: 'account-a',
      validation: 'valid' as const,
    };
    const serverBinding = {
      /** 中文：同一 Service 的 Server 计费绑定。 */
      bindingId: 'stt:tencent-asr:tencent-sentence:server::',
      domain: 'stt' as const,
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server' as const,
      validation: 'valid' as const,
    };
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [byokBinding, serverBinding],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: byokBinding.bindingId,
      },
      onSttServiceChange,
    } as never);

    const card = container.querySelector(
      '[data-stt-service-id="tencent-sentence"]'
    );
    expect(
      container.querySelectorAll('[data-stt-service-id="tencent-sentence"]')
    ).toHaveLength(1);
    expect(card?.textContent).toContain('BYOK');
    expect(card?.textContent).toContain('Server');
    const serverBadge = Array.from(card?.querySelectorAll('button') ?? []).find(
      button => button.textContent?.trim() === 'Server'
    );
    act(() => {
      serverBadge?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSttServiceChange).toHaveBeenCalledWith(
      'tencent-asr',
      'tencent-sentence',
      'server',
      serverBinding.bindingId
    );
  });

  it('移除当前 STT Service 时把 Service ID 交给业务处理器，而不按 Provider 整体删除', async () => {
    const onSttProviderRemove = vi.fn();
    const byokBinding = createTencentSttBinding(
      'tencent-sentence',
      'byok',
      'account-a'
    );
    const serverBinding = createTencentSttBinding(
      'tencent-sentence',
      'server'
    );
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [byokBinding, serverBinding],
      /** 中文：Server 当前已选中，但移除动作仍只针对该 Service 的 BYOK。 */
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: serverBinding.bindingId,
      },
      onSttProviderRemove,
    } as never);

    const card = container.querySelector(
      '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-sentence"]'
    );
    openCapabilityMenu(card);
    const removeButton = Array.from(card?.querySelectorAll('button') ?? []).find(
      button => button.textContent?.trim() === 'Remove'
    );
    expect(removeButton).toBeTruthy();

    await act(async () => {
      removeButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(onSttProviderRemove).toHaveBeenCalledWith(
      'tencent-asr',
      'tencent-sentence'
    );
  });

  it('Server-only STT Service 不显示移除按钮', () => {
    const serverBinding = createTencentSttBinding(
      'tencent-sentence',
      'server'
    );
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [serverBinding],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: serverBinding.bindingId,
      },
    } as never);

    const card = container.querySelector(
      '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-sentence"]'
    );
    expect(
      Array.from(card?.querySelectorAll('button') ?? []).some(
        button => button.textContent?.trim() === 'Remove'
      )
    ).toBe(false);
  });

  it('安全存储移除失败时向用户显示错误而不静默忽略', async () => {
    const onSttProviderRemove = vi
      .fn()
      .mockRejectedValue(new Error('vault unavailable'));
    const byokBinding = createTencentSttBinding(
      'tencent-sentence',
      'byok'
    );
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [byokBinding],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: byokBinding.bindingId,
      },
      onSttProviderRemove,
    } as never);
    const card = container.querySelector(
      '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-sentence"]'
    );
    openCapabilityMenu(card);
    const removeButton = Array.from(card?.querySelectorAll('button') ?? []).find(
      button => button.textContent?.trim() === 'Remove'
    );

    await act(async () => {
      removeButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Failed to remove BYOK credentials'
    );
  });

  it('只展示同一凭据下验证通过的 STT Service 卡片', () => {
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [
        createTencentSttBinding('tencent-sentence', 'byok'),
      ],
    } as never);

    expect(
      container.querySelector('[data-stt-service-id="tencent-sentence"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-stt-service-id="tencent-realtime"]')
    ).toBeNull();
  });

  it('未显式选择 Service 时，设置页不擅自高亮任何能力卡', () => {
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [
        createTencentSttBinding('tencent-sentence', 'byok'),
        createTencentSttBinding('tencent-realtime', 'byok'),
      ],
    } as never);

    expect(
      container
        .querySelector('[data-stt-service-id="tencent-realtime"]')
        ?.getAttribute('data-selected')
    ).toBe('false');
    expect(
      container
        .querySelector('[data-stt-service-id="tencent-sentence"]')
        ?.getAttribute('data-selected')
    ).toBe('false');
  });

  it('shows Server billing text only when the selected Tencent source is Server', () => {
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [
        createTencentSttBinding('tencent-sentence', 'server'),
        createTencentSttBinding('tencent-realtime', 'server'),
      ],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: createTencentSttBinding('tencent-sentence', 'server')
          .bindingId,
      },
    } as never);

    const sentenceCard = container.querySelector(
      '[data-stt-service-id="tencent-sentence"]'
    );
    const realtimeCard = container.querySelector(
      '[data-stt-service-id="tencent-realtime"]'
    );
    expect(sentenceCard?.textContent).toContain('billed per request on Server');
    expect(realtimeCard?.textContent).toContain(
      'billed by session duration on Server'
    );
  });

  it('shows only the macOS Speech provider authorization in settings', () => {
    const { container } = renderSection({
      sttAvailableProviders: ['macos'],
      sttMacosAuthStatus: {
        microphone: 'authorized',
        speech: 'authorized',
        micGranted: true,
        speechGranted: true,
      },
    });

    const card = container.querySelector('[data-stt-provider-id="macos"]');
    expect(card?.textContent).toContain('Authorized');
    expect(card?.textContent).not.toContain(
      'System audio capture requires screen recording permission.'
    );
    expect(
      card?.querySelector('.capability-authorization')
    ).not.toBeNull();
    expect(
      card?.querySelector('.capability-authorization details[open]')
    ).toBeNull();
  });

  it('keeps denied authorization details collapsed while preserving the recovery action', () => {
    const requestMacosPermission = vi.fn();
    const { container } = renderSection({
      sttAvailableProviders: ['macos'],
      sttMacosAuthStatus: {
        microphone: 'authorized',
        speech: 'denied',
        micGranted: true,
        speechGranted: false,
      },
      onRequestSttMacosAuthStatus: requestMacosPermission,
    });

    const card = container.querySelector('[data-stt-provider-id="macos"]');
    const detailsToggle = card?.querySelector(
      '.capability-authorization summary'
    );
    const authorizationButton = card?.querySelector(
      '[data-testid="provider-auth-action"]'
    );

    expect(detailsToggle).not.toBeNull();
    expect(authorizationButton?.textContent).toBe('Open System Settings');
    expect(
      card?.querySelector('.capability-authorization details[open]')
    ).toBeNull();

    act(() => {
      authorizationButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(requestMacosPermission).toHaveBeenCalledTimes(1);

    act(() => {
      detailsToggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(
      card?.querySelector('.capability-authorization details[open]')
    ).not.toBeNull();
  });

  it('keeps the authorization action aligned with speech when both permissions are missing', () => {
    const requestMacosPermission = vi.fn();
    const { container } = renderSection({
      sttAvailableProviders: ['macos'],
      sttMacosAuthStatus: {
        microphone: 'authorized',
        speech: 'not_determined',
        micGranted: true,
        speechGranted: false,
      },
      onRequestSttMacosAuthStatus: requestMacosPermission,
    });

    const card = container.querySelector('[data-stt-provider-id="macos"]');
    const authorizationButton = Array.from(
      card?.querySelectorAll('button') ?? []
    ).find(button => button.textContent === 'Request access');
    expect(authorizationButton).toBeTruthy();

    act(() => {
      authorizationButton?.click();
    });
    expect(requestMacosPermission).toHaveBeenCalledTimes(1);
  });

  it('renders openai embedding provider when openai is available', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: '',
      },
      embeddingProviderLastValidatedAt: {
        openai: null,
      },
      embeddingProviderErrors: {
        openai: null,
      },
    });
    const embeddingCard = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    expect(embeddingCard).not.toBeNull();
    expect(embeddingCard?.textContent).toContain('OpenAI');
  });

  it('renders aliyun embedding provider when catalog exposes it', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['aliyun' as never],
      embeddingModelOptions: {
        aliyun: ['text-embedding-v4'],
      } as never,
      embeddingSelectedModels: {
        aliyun: '',
      } as never,
      embeddingProviderOrigins: {
        aliyun: 'server',
      } as never,
      embeddingProviderSourceCapabilities: {
        aliyun: { byok: true, server: true },
      } as never,
      embeddingProviderLastValidatedAt: {
        aliyun: null,
      } as never,
      embeddingProviderErrors: {
        aliyun: null,
      } as never,
    });
    const embeddingCard = container.querySelector(
      '[data-embedding-provider-id="aliyun"]'
    );
    expect(embeddingCard).not.toBeNull();
    expect(embeddingCard?.textContent).toContain('Alibaba Cloud DashScope');
  });

  it('renders OCR domain as built-in local capability instead of empty error', () => {
    const { container } = renderSection({
      textAvailableProviders: ['openai'],
      embeddingAvailableProviders: ['ollama'],
      sttAvailableProviders: ['macos'],
    });

    expect(container.textContent).toContain('Text Models');
    expect(container.textContent).toContain('Embedding');
    expect(container.textContent).toContain('Speech-to-Text');
    expect(container.textContent).toContain('OCR');
    expect(container.textContent).toContain('Tesseract');
    expect(container.textContent).toContain('PP-OCRv6 Small');
    expect(container.textContent).not.toContain(
      'No OCR providers yet. Validate a provider below to add one.',
    );
  });

  it('renders error styling when provider error flag is set', () => {
    const { container } = renderSection({
      aiProviderErrors: {
        openai: 'provider_not_configured',
        claude: null,
        aliyun: null,
        ollama: null,
      },
    });
    const card = container.querySelector('[data-provider-id="openai"]');
    if (!card) {
      throw new Error('Provider card not found');
    }
    expect(card.getAttribute('data-health-error')).toBe('true');
    expect(card.querySelector('[data-tone="warning"]')).not.toBeNull();
  });

  it('renders provider-specific error message for openai embedding card', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      activeEmbeddingProvider: 'openai',
      embeddingProviderErrors: {
        openai: 'provider_not_configured',
      },
      embeddingProviderLastValidatedAt: {
        openai: null,
      },
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: '',
      },
    });

    const openAiEmbeddingCard = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    expect(openAiEmbeddingCard?.textContent).toContain(
      'Model is not available for this OpenAI credential.'
    );
    expect(openAiEmbeddingCard?.textContent).not.toContain(
      'Model not found for this Ollama server.'
    );
  });

  it('renders claude card without explicit byok map props', () => {
    const { container } = renderSection({
      textAvailableProviders: ['claude'],
      activeAiProvider: 'claude',
      aiProviderOrigins: {
        openai: null,
        claude: 'server',
        aliyun: null,
        ollama: null,
      },
      aiProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        claude: { byok: true, server: true },
        aliyun: { byok: false, server: false },
        ollama: { byok: false, server: false },
      },
      aiModelOptions: {
        openai: [],
        claude: ['claude-3-5-sonnet-20240620'],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: '',
        claude: 'claude-3-5-sonnet-20240620',
        aliyun: '',
        ollama: '',
      },
      providerLastValidatedAt: {
        openai: null,
        claude: Date.now(),
        aliyun: null,
        ollama: null,
      },
      aiProviderErrors: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      byokCredentialSummariesByProvider: undefined,
      aiByokSelectedKeyIds: undefined,
      embeddingByokSelectedKeyIds: undefined,
    });

    const claudeCard = container.querySelector('[data-provider-id="claude"]');
    expect(claudeCard).not.toBeNull();
    expect(claudeCard?.textContent).toContain('Claude');
  });

  it('renders invalid ai provider as selected red card with revalidate action', () => {
    const { container, onProviderValidate } = renderSection({
      textAvailableProviders: ['ollama'],
      activeAiProvider: 'ollama',
      aiProviderOrigins: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: 'byok',
      },
      aiProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: true, server: false },
      },
      aiModelOptions: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: 'llama3',
      },
      aiByokSelectedKeyIds: { ollama: 'ollama-key' },
      aiProviderHealth: {
        ollama: {
          status: 'invalid',
          code: 'catalog_empty',
          source: 'byok',
          canRevalidate: true,
          canDelete: true,
        },
      },
    });

    const card = container.querySelector('[data-provider-id="ollama"]');
    const revalidateButton = Array.from(
      container.querySelectorAll('button')
    ).find(button => button.textContent === 'Revalidate');
    if (!card || !revalidateButton) {
      throw new Error('Expected invalid ai provider controls');
    }

    expect(card.getAttribute('data-health-error')).toBe('true');
    expect(card.textContent).toContain(
      'This service has no available models for this capability. Check its installed models, then revalidate.'
    );

    act(() => {
      revalidateButton.click();
    });

    expect(onProviderValidate).toHaveBeenCalledWith('ollama');
  });

  it('renders invalid embedding provider with delete action', async () => {
    const onAvailableProviderRemove = vi.fn();
    const { container, onEmbeddingProviderRevalidate } = renderSection({
      embeddingAvailableProviders: ['openai'],
      activeEmbeddingProvider: 'openai',
      embeddingProviderOrigins: {
        openai: 'byok',
        ollama: null,
        aliyun: null,
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        ollama: { byok: false, server: false },
        aliyun: { byok: false, server: false },
      },
      embeddingModelOptions: {
        openai: [],
      },
      embeddingSelectedModels: {
        openai: 'text-embedding-3-small',
      },
      embeddingProviderHealth: {
        openai: {
          status: 'invalid',
          code: 'model_unavailable',
          source: 'byok',
          canRevalidate: true,
          canDelete: true,
        },
      },
      onAvailableProviderRemove,
    });

    const card = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    if (!card) {
      throw new Error('Expected invalid embedding provider controls');
    }
    const revalidateButton = Array.from(card.querySelectorAll('button')).find(
      button => button.textContent === 'Revalidate'
    );
    openCapabilityMenu(card);
    const deleteButton = card.querySelector<HTMLButtonElement>('[data-action-id="remove"]');
    if (!revalidateButton || !deleteButton) {
      throw new Error('Expected invalid embedding provider controls');
    }

    expect(card.getAttribute('data-health-error')).toBe('true');
    expect(card.textContent).toContain(
      "This model is no longer available. Check the service's models, then revalidate."
    );

    await act(async () => {
      revalidateButton.click();
      deleteButton.click();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(onEmbeddingProviderRevalidate).toHaveBeenCalledWith('openai');
    expect(onAvailableProviderRemove).toHaveBeenCalledWith('openai');
  });

  it('selected BYOK Embedding with a recoverable error exposes revalidation without health snapshot', () => {
    const { container, onEmbeddingProviderRevalidate } = renderSection({
      embeddingAvailableProviders: ['openai'],
      activeEmbeddingProvider: 'openai',
      embeddingProviderOrigins: {
        openai: 'byok',
        ollama: null,
        aliyun: null,
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        ollama: { byok: false, server: false },
        aliyun: { byok: false, server: false },
      },
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: 'text-embedding-3-small',
      },
      embeddingProviderErrors: {
        openai: 'provider_not_configured',
      },
      embeddingProviderHealth: {},
    });

    const card = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    const revalidateButton = Array.from(
      card?.querySelectorAll('button') ?? []
    ).find(button => button.textContent === 'Revalidate');
    expect(revalidateButton).toBeDefined();

    act(() => {
      revalidateButton?.click();
    });

    expect(onEmbeddingProviderRevalidate).toHaveBeenCalledWith('openai');
  });

  it('Embedding Server 错误态不展示 BYOK 凭据重新验证按钮', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      activeEmbeddingProvider: 'openai',
      embeddingProviderOrigins: {
        openai: 'server',
        ollama: null,
        aliyun: null,
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: false, server: true },
        ollama: { byok: false, server: false },
        aliyun: { byok: false, server: false },
      },
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: 'text-embedding-3-small',
      },
      embeddingProviderErrors: {
        openai: 'provider_not_configured',
      },
      embeddingProviderHealth: {},
    });

    const card = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    const revalidateButton = Array.from(
      card?.querySelectorAll('button') ?? []
    ).find(button => button.textContent === 'Revalidate');
    expect(revalidateButton).toBeUndefined();
  });

  it('renders compatibility notice when incompatible knowledge bases exist', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      activeEmbeddingProvider: 'openai',
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: 'text-embedding-3-small',
      },
      embeddingProviderLastValidatedAt: {
        openai: null,
      },
      embeddingProviderErrors: {
        openai: null,
      },
      incompatibleKnowledgeBases: [
        { id: 'kb-ollama', name: 'Ollama KB', providerLabel: 'Ollama (nomic-embed-text)', providerId: 'ollama' },
      ],
    });

    const notice = container.querySelector('[data-testid="embedding-compatibility-prompt"]');
    expect(notice).not.toBeNull();
    expect(notice?.textContent).toContain('Knowledge Base Compatibility');
    expect(notice?.textContent).toContain('Ollama KB');
  });

  it('does not render compatibility notice when no incompatible knowledge bases', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      activeEmbeddingProvider: 'openai',
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: 'text-embedding-3-small',
      },
      embeddingProviderLastValidatedAt: {
        openai: null,
      },
      embeddingProviderErrors: {
        openai: null,
      },
      incompatibleKnowledgeBases: [],
    });

    const notice = container.querySelector('[data-testid="embedding-compatibility-prompt"]');
    expect(notice).toBeNull();
  });

  it('不把无效 STT Binding 渲染成可选择卡片', () => {
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [
        {
          /** 中文：模拟持续识别验证失败的 Binding。 */
          bindingId: createCapabilityBindingId({
            domain: 'stt',
            providerId: 'tencent-asr',
            serviceId: 'tencent-realtime',
            source: 'byok',
            secretsProfileId: 'profile-a',
            credentialId: 'account-a',
          }),
          domain: 'stt',
          providerId: 'tencent-asr',
          serviceId: 'tencent-realtime',
          source: 'byok',
          secretsProfileId: 'profile-a',
          credentialId: 'account-a',
          validation: 'invalid',
          validationReason: 'tencent_realtime_not_enabled',
        },
      ],
    });

    expect(
      container.querySelector(
        '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-realtime"]'
      )
    ).toBeNull();
  });
});
