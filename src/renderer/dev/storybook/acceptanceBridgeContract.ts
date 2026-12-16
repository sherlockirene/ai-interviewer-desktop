// 中文：从正式 Preload API 派生验收适配契约，外部接口新增时必须明确支持策略。
import type { PreloadAPI } from 'preload/api';
import type {
  AcceptanceGroupContract,
  AcceptanceMethodGroup,
} from './acceptanceMethodPolicy';
export { ACCEPTANCE_METHOD_POLICY } from './acceptanceMethodPolicy';

/** 中文：所有正式接口都登记适配或不可用，禁止静默继承其他宿主实现。 */
export const ACCEPTANCE_BOUNDARY_POLICY = {
  sayHelloFromBridge: 'unavailable',
  username: 'unavailable',
  logger: 'unavailable',
  onNavigate: 'adapted',
  audioRecording: 'adapted',
  audioDevices: 'adapted',
  stt: 'adapted',
  ai: 'adapted',
  tts: 'adapted',
  localModels: 'adapted',
  capabilities: 'adapted',
  auth: 'adapted',
  softwareTrial: 'adapted',
  /** 中文：真实一次性支付只在正式 Electron 账户设置中使用，完整应用 Story 明确隔离。 */
  billing: 'unavailable',
  /** 中文：订阅验收仅连接确定性的内存目录、账户状态与签约回执。 */
  /** 中文：只验证订阅 UI 的内存适配；资质取得前自动续费暂不投入正式业务。 */
  alipaySubscription: 'adapted',
  alipaySubscriptionTest: 'unavailable',
  clientConfig: 'unavailable',
  ocr: 'adapted',
  authorization: 'adapted',
  /** 中文：验收故事把安全外链动作替换为无副作用的内存空操作。 */
  external: 'adapted',
  /** 中文：验收环境不打开系统文件保存对话框。 */
  notificationExport: 'unavailable',
  settings: 'adapted',
  byokSecrets: 'adapted',
  interviewReplay: 'adapted',
  reviewPlan: 'adapted',
  knowledgeImports: 'adapted',
  update: 'unavailable',
  runtime: 'metadata',
  shortcut: 'adapted',
  window: 'unavailable',
  screenshot: 'unavailable',
  dev: 'unavailable',
  readFile: 'unavailable',
  cleanupTemp: 'unavailable',
} as const satisfies Record<
  keyof PreloadAPI,
  'adapted' | 'unavailable' | 'metadata'
>;

/** 中文：数据适配器支持的方法继承正式输入输出类型；未适配方法明确不可用。 */
export type AcceptanceBridgeContract = {
  /** 中文：适配对象组的实现由逐方法策略推导，新增适配方法立即成为必需。 */
  [G in Exclude<AcceptanceMethodGroup, 'ocr'>]: AcceptanceGroupContract<G>;
} & {
  /** 中文：宿主导航订阅不连接 Electron。 */
  onNavigate: PreloadAPI['onNavigate'];
  /** 中文：没有当前场景截图数据时明确不可用。 */
  ocr: AcceptanceGroupContract<'ocr'> | undefined;
  /** 中文：当前验收不启动原生更新。 */
  update: undefined;
  /** 中文：固定的平台条件。 */
  runtime: PreloadAPI['runtime'];
};
