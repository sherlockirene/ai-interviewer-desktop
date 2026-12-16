import type { Step } from 'react-joyride';
import { prepareSettingsStep } from './settingsTourPresentation';
import { TOUR_TEXT } from './text/tourText';

/**
 * Dynamic settings tour steps for Server and BYOK modes.
 *
 * BYOK mode: 6 steps (3 BYOK add steps + 3 domain selection steps)
 * Server mode: 4 steps, plus login when initially anonymous.
 *
 * Shimmer targets are resolved dynamically based on available providers.
 */

export interface SettingsTourContext {
  /** 中文：当前设置可见的文本服务标识，仅用于引导文案和高亮。 */
  textProviders: string[];
  /** 中文：当前设置可见的向量服务标识。 */
  embeddingProviders: string[];
  /** 中文：当前设置可见的语音服务标识。 */
  sttProviders: string[];
  /** 中文：设置页各能力的来源；STT 还可能使用本地能力。 */
  providerSourceByDomain: Record<
    string,
    Record<string, 'byok' | 'server' | 'local'>
  >;
}

export interface SettingsTourResult {
  /** 中文：本次引导的有序展示步骤。 */
  steps: Step[];
  /** 中文：与展示步骤逐项对应的高亮选择器。 */
  shimmerTargets: (string | null)[];
}

/** Resolve shimmer CSS selector for a provider domain. */
export function resolveShimmerTarget(
  /** 中文：需要定位的能力分类。 */
  domain: 'text' | 'embedding' | 'stt',
  /** 中文：设置页已展示的服务，不创建新的业务默认选择。 */
  availableProviders: string[],
  /** 中文：仅决定高亮哪个来源的按钮，不更改设置。 */
  preferredSource: 'byok' | 'server',
  /** 中文：设置页冻结的 Provider 来源，仅用于定位引导目标。 */
  providerSourceByDomain: Record<
    string,
    Record<string, 'byok' | 'server' | 'local'>
  >
): string | null {
  if (availableProviders.length === 0) return null;
  // store domain key: 'ai' for text, 'embedding'/'stt' as-is
  const storeDomain = domain === 'text' ? 'ai' : domain;
  const domainSource = providerSourceByDomain[storeDomain] ?? {};
  const preferred = availableProviders.find(
    p => domainSource[p] === preferredSource
  );
  const target = preferred ?? availableProviders[0];
  if (domain === 'stt') {
    return `[data-stt-provider-id="${target}"] [data-testid="stt-provider-select"]`;
  }
  if (domain === 'embedding') {
    return `[data-embedding-provider-id="${target}"] [data-testid="provider-card-select"]`;
  }
  return `[data-provider-id="${target}"] [data-testid="provider-card-select"]`;
}

/** Resolve tooltip description based on provider count. */
function resolveDomainDesc(
  emptyDesc: string,
  singleDesc: string,
  multiDesc: string,
  count: number
): string {
  if (count === 0) return emptyDesc;
  if (count === 1) return singleDesc;
  return multiDesc;
}

const LLM_CARDS = '[data-testid="settings-text-cards"]';
const EMBEDDING_CARDS = '[data-testid="settings-embedding-cards"]';
const STT_CARDS = '[data-testid="settings-stt-cards"]';

export function getServerSettingsSteps(
  /** 中文：设置页当前可用服务快照。 */
  ctx: SettingsTourContext,
  /** 中文：引导开始时的登录状态；本次运行中不删除登录步骤。 */
  isAuthenticated = false,
  /** 中文：实例存活检查，只阻止退出后迟到的展示操作。 */
  isActive?: () => boolean
): SettingsTourResult {
  const steps: Step[] = [
    // Login step (first, only when not authenticated)
    ...(!isAuthenticated
      ? [
          {
            target: '[data-testid="settings-billing-section"]',
            title: TOUR_TEXT.settingsTour.serverLoginTitle,
            id: 'login',
            content: TOUR_TEXT.settingsTour.serverLoginDesc,
            placement: 'bottom' as const,
            blockTargetInteraction: false,
            skipBeacon: true,
          },
        ]
      : []),
    {
      target: '[data-testid="settings-billing-section"]',
      title: TOUR_TEXT.settingsTour.serverBillingTitle,
      id: 'billing',
      content: TOUR_TEXT.settingsTour.serverBillingDesc,
      placement: 'top',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: LLM_CARDS,
      title: TOUR_TEXT.settingsTour.serverSelectLlmTitle,
      content: resolveDomainDesc(
        TOUR_TEXT.settingsTour.serverSelectLlmDesc_empty,
        TOUR_TEXT.settingsTour.serverSelectLlmDesc_single,
        TOUR_TEXT.settingsTour.serverSelectLlmDesc_multi,
        ctx.textProviders.length
      ),
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: EMBEDDING_CARDS,
      title: TOUR_TEXT.settingsTour.serverSelectEmbeddingTitle,
      content: resolveDomainDesc(
        TOUR_TEXT.settingsTour.serverSelectEmbeddingDesc_empty,
        TOUR_TEXT.settingsTour.serverSelectEmbeddingDesc_single,
        TOUR_TEXT.settingsTour.serverSelectEmbeddingDesc_multi,
        ctx.embeddingProviders.length
      ),
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: STT_CARDS,
      title: TOUR_TEXT.settingsTour.serverSelectSttTitle,
      content: resolveDomainDesc(
        TOUR_TEXT.settingsTour.serverSelectSttDesc_empty,
        TOUR_TEXT.settingsTour.serverSelectSttDesc_single,
        TOUR_TEXT.settingsTour.serverSelectSttDesc_multi,
        ctx.sttProviders.length
      ),
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
  ];

  const shimmerTargets = [
    ...(!isAuthenticated
      ? ['[data-testid="auth-login-submit-button"]' as string | null]
      : []),
    null, // billing
    resolveShimmerTarget(
      'text',
      ctx.textProviders,
      'server',
      ctx.providerSourceByDomain
    ),
    resolveShimmerTarget(
      'embedding',
      ctx.embeddingProviders,
      'server',
      ctx.providerSourceByDomain
    ),
    resolveShimmerTarget(
      'stt',
      ctx.sttProviders,
      'server',
      ctx.providerSourceByDomain
    ),
  ];

  return {
    steps: steps.map(s => ({
      ...s,
      dismissKeyAction: false as const,
      before: () => prepareSettingsStep(s.target, isActive),
    })),
    shimmerTargets,
  };
}

export function getByokSettingsSteps(
  /** 中文：BYOK 引导只消费现有服务目录，不依赖账户登录状态。 */
  ctx: SettingsTourContext,
  /** 中文：实例存活检查，不参与配置或能力选择。 */
  isActive?: () => boolean
): SettingsTourResult {
  const steps: Step[] = [
    {
      target: '[data-testid="byok-add-toggle"]',
      title: TOUR_TEXT.settingsTour.byokAddToggleTitle,
      content: TOUR_TEXT.settingsTour.byokAddToggleDesc,
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="byok-add-form"]',
      title: TOUR_TEXT.settingsTour.byokAddFormTitle,
      content: TOUR_TEXT.settingsTour.byokAddFormDesc,
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: '[data-testid="byok-add-submit"]',
      // 中文：验证失败会改变弹窗高度；聚光完整表单，保留错误及修改输入的可见性。
      spotlightTarget: '[data-testid="byok-add-form"]',
      title: TOUR_TEXT.settingsTour.byokAddSubmitTitle,
      content: TOUR_TEXT.settingsTour.byokAddSubmitDesc,
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: LLM_CARDS,
      title: TOUR_TEXT.settingsTour.byokSelectLlmTitle,
      content: resolveDomainDesc(
        TOUR_TEXT.settingsTour.byokSelectLlmDesc_empty,
        TOUR_TEXT.settingsTour.byokSelectLlmDesc_single,
        TOUR_TEXT.settingsTour.byokSelectLlmDesc_multi,
        ctx.textProviders.length
      ),
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: EMBEDDING_CARDS,
      title: TOUR_TEXT.settingsTour.byokSelectEmbeddingTitle,
      content: resolveDomainDesc(
        TOUR_TEXT.settingsTour.byokSelectEmbeddingDesc_empty,
        TOUR_TEXT.settingsTour.byokSelectEmbeddingDesc_single,
        TOUR_TEXT.settingsTour.byokSelectEmbeddingDesc_multi,
        ctx.embeddingProviders.length
      ),
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
    {
      target: STT_CARDS,
      title: TOUR_TEXT.settingsTour.byokSelectSttTitle,
      content: resolveDomainDesc(
        TOUR_TEXT.settingsTour.byokSelectSttDesc_empty,
        TOUR_TEXT.settingsTour.byokSelectSttDesc_single,
        TOUR_TEXT.settingsTour.byokSelectSttDesc_multi,
        ctx.sttProviders.length
      ),
      placement: 'bottom',
      blockTargetInteraction: false,
      skipBeacon: true,
    },
  ];

  const shimmerTargets = [
    '[data-testid="byok-add-toggle"]', // toggle
    '[data-testid="byok-add-form"]', // form
    '[data-testid="byok-add-submit"]', // submit
    resolveShimmerTarget(
      'text',
      ctx.textProviders,
      'byok',
      ctx.providerSourceByDomain
    ),
    resolveShimmerTarget(
      'embedding',
      ctx.embeddingProviders,
      'byok',
      ctx.providerSourceByDomain
    ),
    resolveShimmerTarget(
      'stt',
      ctx.sttProviders,
      'byok',
      ctx.providerSourceByDomain
    ),
  ];

  return {
    steps: steps.map(s => ({
      ...s,
      dismissKeyAction: false as const,
      before: () => prepareSettingsStep(s.target, isActive),
    })),
    shimmerTargets,
  };
}
