// 中文：逐方法登记验收边界；新增正式方法必须明确适配或不可用，不允许默认漏项。
import type { PreloadAPI } from 'preload/api';
import type { ACCEPTANCE_BOUNDARY_POLICY } from './acceptanceBridgeContract';

/** 中文：顶层声明为适配的对象接口组，导航函数单独保留正式契约。 */
export type AcceptanceMethodGroup = Exclude<
  {
    [G in keyof typeof ACCEPTANCE_BOUNDARY_POLICY]: (typeof ACCEPTANCE_BOUNDARY_POLICY)[G] extends 'adapted'
      ? G
      : never;
  }[keyof typeof ACCEPTANCE_BOUNDARY_POLICY],
  'onNavigate'
>;
/** 中文：每个正式组内键均需登记；新方法使类型检查失败直到作出边界决定。 */
type CompleteMethodPolicy = {
  [G in AcceptanceMethodGroup]: Record<
    keyof PreloadAPI[G],
    'adapted' | 'unavailable'
  >;
};

export const ACCEPTANCE_METHOD_POLICY = {
  /** 只允许使用隔离内存中的已生成音频，不访问真实录音设备。 */
  audioRecording: {
    saveGeneratedPlaybackAudio: 'adapted',
    readPlaybackAudio: 'adapted',
    deletePlaybackAudio: 'adapted',
    start: 'unavailable',
    stop: 'unavailable',
    getState: 'unavailable',
    onAudioEvidenceError: 'unavailable',
    onData: 'unavailable',
  },
  /** 中文：正式设置与能力目录完整适配。 */
  settings: { getItem: 'adapted', setItem: 'adapted', removeItem: 'adapted' },
  /** 中文：仅模拟有界静音 WAV 与取消，不触及真实模型或扣费。 */
  tts: {
    getLocalStatus: 'adapted',
    synthesize: 'adapted',
    cancel: 'adapted',
    dispose: 'adapted',
  },
  /** 中文：固定模型部署状态在故事内存独立持有。 */
  localModels: {
    getState: 'adapted',
    subscribe: 'adapted',
    action: 'adapted',
    dismissPrompt: 'adapted',
  },
  capabilities: { getSnapshot: 'adapted' },
  /** 中文：快捷键均由独立内存接口处理。 */
  shortcut: {
    getConfig: 'adapted',
    getAllActions: 'adapted',
    getDefaults: 'adapted',
    validateBinding: 'adapted',
    updateBinding: 'adapted',
    removeBinding: 'adapted',
    resetDefaults: 'adapted',
    setContext: 'adapted',
    onConfigChanged: 'adapted',
    onActionTriggered: 'adapted',
    onRegisterFailed: 'adapted',
    onVisibilityChanged: 'adapted',
    testTriggerAction: 'adapted',
  },
  /** 中文：匿名账户场景允许的请求，不连接真实账户。 */
  softwareTrial: { getStatus: 'adapted' },
  auth: {
    loginPassword: 'adapted',
    refreshSession: 'adapted',
    logout: 'adapted',
    getProfile: 'adapted',
    completeOnboarding: 'unavailable',
    getProviderCatalog: 'adapted',
    getSessionSnapshot: 'adapted',
    clearSession: 'adapted',
    getSavedCredentials: 'adapted',
    getRecentCredentials: 'adapted',
    removeRecentCredential: 'unavailable',
  },
  /** 中文：订阅页面只访问内存套餐和订阅状态，绝不触达真实支付宝。 */
  /** 中文：订阅验收使用内存假实现，不访问真实支付宝；资质取得前暂不投入正式业务。 */
  alipaySubscription: {
    listPlans: 'adapted',
    getMine: 'adapted',
    createCheckout: 'adapted',
    createUpgrade: 'adapted',
    cancelAtPeriodEnd: 'adapted',
  },
  /** 中文：签约链接在 Full Application 验收中不会打开系统浏览器。 */
  external: { openExternal: 'adapted' },
  /** 中文：凭据仅适配虚构摘要和一组 Story 假值；创建与宿主明文读取不开放。 */
  byokSecrets: {
    listCredentialSummaries: 'adapted',
    createCredentialPayload: 'unavailable',
    updateCredentialPayload: 'unavailable',
    removeCredential: 'adapted',
    revealCredentialField: 'adapted',
    readDefaultCredentialValue: 'adapted',
    getLastUsedCredentialId: 'adapted',
    setLastUsedCredentialId: 'adapted',
    resolveAiRuntimeCredential: 'adapted',
    listProfileProviderSnapshots: 'adapted',
    listProfiles: 'adapted',
    createProfile: 'unavailable',
    renameProfile: 'unavailable',
    deleteProfile: 'unavailable',
  },
  /** 中文：回放由当前会话内存实现完整处理。 */
  interviewReplay: {
    listSessions: 'adapted',
    getSession: 'adapted',
    upsertSession: 'adapted',
    updateSession: 'adapted',
    deleteSession: 'adapted',
    listCards: 'adapted',
    listContextCardsBefore: 'adapted',
    listCardsLite: 'adapted',
    getCardDetail: 'adapted',
    cancelCardDetail: 'adapted',
    upsertCard: 'adapted',
    updateCard: 'adapted',
    deleteCard: 'adapted',
    countCards: 'adapted',
    countSessions: 'adapted',
  },
  /** 中文：计划与练习已实现方法；生成、状态修改等场景需另行扩展适配。 */
  reviewPlan: {
    getCardQuestionSpeech: 'adapted',
    getCardQuestionSpeechHistory: 'adapted',
    deleteCardQuestionSpeech: 'adapted',
    saveCardQuestionSpeech: 'adapted',
    saveStudyDirectionProposal: 'adapted',
    getStudyDirectionProposal: 'adapted',
    saveArtifact: 'unavailable',
    getArtifact: 'adapted',
    createPlan: 'unavailable',
    listPlans: 'adapted',
    getCurrentPlanBundle: 'adapted',
    updatePlanStatus: 'unavailable',
    archivePlan: 'unavailable',
    restorePlan: 'unavailable',
    deletePlan: 'unavailable',
    commitPlanVersion: 'unavailable',
    savePracticeAttempt: 'adapted',
    commitPracticeReview: 'adapted',
    saveCardMemoryState: 'unavailable',
    saveDailyQueueSnapshot: 'adapted',
    saveGraphCheckpoint: 'unavailable',
    getGraphCheckpoint: 'adapted',
    saveGenerationJob: 'unavailable',
    getGenerationJob: 'adapted',
    listGenerationJobs: 'adapted',
    saveEvaluation: 'adapted',
    getLatestEvaluation: 'adapted',
    savePendingPatch: 'unavailable',
    getPendingPatch: 'adapted',
    getLatestPendingPatch: 'adapted',
    getPendingPatchByInputFingerprint: 'unavailable',
    getPracticeCard: 'adapted',
    listPracticeAttempts: 'adapted',
    listCardMemoryStates: 'adapted',
    listCardReviewLogs: 'adapted',
    getDailyQueueSnapshot: 'adapted',
    saveExamResult: 'unavailable',
    listExamResults: 'adapted',
    savePracticeSession: 'adapted',
    getPracticeSession: 'adapted',
    getActivePracticeSession: 'adapted',
  },
  /** 中文：知识正文和分块清单只进入当前验收会话的隔离内存。 */
  knowledgeImports: {
    restoreContext: 'unavailable',
    create: 'adapted',
    get: 'adapted',
    list: 'adapted',
    save: 'adapted',
    updateProgress: 'adapted',
    remove: 'adapted',
  },
  /** 中文：不枚举真实硬件，仅提供空输入目录。 */
  audioDevices: { listInputDevices: 'adapted' },
  /** 中文：AI 生成只走确定性 Story 桥，Embedding 可注入检索故障；不访问 Provider 或计费服务。 */
  ai: {
    __dangerousRequestState: 'unavailable',
    writeAiTaskDebugFile: 'unavailable',
    validateProvider: 'unavailable',
    listProviderModels: 'unavailable',
    validateProviderModel: 'unavailable',
    executeAiTask: 'adapted',
    generateEmbedding: 'adapted',
    generateEmbeddings: 'adapted',
    cancelEmbedding: 'adapted',
    streamAiTask: 'adapted',
    cancelAiTask: 'adapted',
    getUsageSettlementState: 'unavailable',
    onUsageSettlementStateChange: 'unavailable',
    getUsageCancelState: 'unavailable',
    onUsageCancelStateChange: 'unavailable',
    getEgressReportState: 'unavailable',
    onEgressReportStateChange: 'unavailable',
    getTokenTelemetryState: 'unavailable',
    onTokenTelemetryStateChange: 'unavailable',
  },
  /** 中文：语音只交付 Story 内确定性文字与电平事件，不访问设备。 */
  stt: {
    startListeningWithRoute: 'adapted',
    stopListening: 'adapted',
    transcribeBoundAudio: 'unavailable',
    cancelBoundAudioTranscription: 'unavailable',
    finalizeRemoteAudioSegment: 'unavailable',
    rotateTranscriptSegmentAtSend: 'unavailable',
    finalizeCurrentTurn: 'unavailable',
    canFinalizeCurrentTurn: 'unavailable',
    commitWindowNow: 'unavailable',
    clearWindowNow: 'adapted',
    previewWindowAudio: 'unavailable',
    debugRefineWindowNow: 'unavailable',
    updateConfig: 'unavailable',
    listInputDevices: 'unavailable',
    validateCredentials: 'unavailable',
    onPartial: 'adapted',
    onFinal: 'adapted',
    onError: 'unavailable',
    onAudioEvidenceError: 'unavailable',
    onLevel: 'adapted',
  },
  /** 中文：权限与截图仅提供内存结果，不开放真实系统操作。 */
  authorization: {
    detect: 'adapted',
    authorize: 'adapted',
    probe: 'unavailable',
    reset: 'unavailable',
  },
  ocr: {
    captureScreenshot: 'adapted',
    resetScreenPermission: 'unavailable',
    recognizeScreenshot: 'adapted',
    cancelRecognition: 'adapted',
  },
} as const satisfies CompleteMethodPolicy;

/** 中文：由策略派生必须实现的方法；不可用方法不得误混入桥接。 */
type AdaptedMethod<G extends AcceptanceMethodGroup> = {
  [M in keyof (typeof ACCEPTANCE_METHOD_POLICY)[G]]: (typeof ACCEPTANCE_METHOD_POLICY)[G][M] extends 'adapted'
    ? M
    : never;
}[keyof (typeof ACCEPTANCE_METHOD_POLICY)[G]];
export type AcceptanceGroupContract<G extends AcceptanceMethodGroup> = Pick<
  PreloadAPI[G],
  Extract<AdaptedMethod<G>, keyof PreloadAPI[G]>
>;
