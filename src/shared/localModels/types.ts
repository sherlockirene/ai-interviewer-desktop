/** 中文：免费本地模型的公共资源协议，不承载账户、Provider参数或用户选择。 */
export type LocalModelId = string & {};
/** 中文：服务引用固定资源身份与独立版本，不携带本机路径。 */
export interface LocalModelReference {
  /** 中文：模型资源目录中的稳定身份。 */ modelId: LocalModelId;
  /** 中文：服务要求的精确资源版本。 */ version: string;
}
/** 中文：随包运行库声明，与模型权重版本分别管理。 */
export interface LocalModelRuntime {
  /** 中文：随应用签名交付的依赖包；声明后不额外复制同一 WASM。 */
  packages?: readonly {
    /** 中文：已固定版本的生产依赖名称。 */ name: string;
    /** 中文：要求的精确依赖版本。 */ version: string;
    /** 中文：包内路径，可含受控平台/架构占位符。 */ requiredFiles: readonly string[];
    /** 中文：各目标平台额外需要的原生库。 */ requiredFilesByTarget?: Readonly<
      Record<string, readonly string[]>
    >;
  }[];
  /** 中文：resources 下的固定相对目录，由随包声明提供。 */ directory: string;
  /** 中文：该运行库的独立版本。 */ version: string;
  /** 中文：运行库必需文件，全部路径相对该目录。 */ requiredFiles: readonly string[];
  /** 中文：已支持的签名包目标平台。 */ targets: readonly string[];
}
/** 中文：受信清单中的单个数据文件；不允许下载可执行运行库。 */
export interface LocalModelFile {
  /** 中文：仅允许models目录内的规范相对路径。 */
  relativePath: string;
  /** 中文：预期文件字节数，供进度与完整性验证使用。 */
  sizeBytes: number;
  /** 中文：固定内容摘要，同时作为OSS不可变对象名。 */
  sha256: string;
}
/** 中文：模型生命周期独立于应用版本；全部字段由随包声明提供。 */
export interface LocalModelDescriptor {
  /** 中文：设置及运行时共用的稳定模型身份。 */
  id: LocalModelId;
  /** 中文：本地模型的能力域。 */
  capability: 'stt' | 'tts' | 'ocr';
  /** 中文：该模型要求的随包运行库，不由能力域猜测。 */
  runtime: LocalModelRuntime;
  /** 中文：可读名称，不含部署状态。 */
  name: string;
  /** 中文：独立模型版本，应用升级不会修改此值。 */
  version: string;
  /** 中文：本次模型文件总大小，不包含随包运行库。 */
  sizeBytes: number;
  /** 中文：完整固定文件清单，升级时需显式发布新版。 */
  files: readonly LocalModelFile[];
}
/** 中文：下载暂停可恢复，校验/部署终态由主进程唯一持有。 */
export type LocalModelPhase =
  | 'missing'
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'deleting'
  | 'ready'
  | 'failed';
/** 中文：Renderer只消费的安全状态，不包含磁盘路径或凭据。 */
export interface LocalModelSnapshot {
  /** 中文：主进程运行库探针结果；旧夹具缺省不代表 OCR 就绪。 */ runtimeReady?: boolean;
  /** 中文：模型的固定声明。 */
  model: LocalModelDescriptor;
  /** 中文：当前部署或下载阶段。 */
  phase: LocalModelPhase;
  /** 中文：已下载字节，包含保留的断点。 */
  downloadedBytes: number;
  /** 中文：可本地化的稳定错误码。 */
  error?: string;
}
/** 中文：窗口不得提交URL、摘要或文件路径，只能操作已声明模型。 */
export type LocalModelAction = 'download' | 'pause' | 'cancel' | 'delete';
/** 中文：所有窗口共享的首次提示与任务快照。 */
export interface LocalModelsState {
  /** 中文：首次提醒是否已处理，跳过后同样持久化。 */
  prompted: boolean;
  /** 中文：本机支持的模型和全部任务。 */
  models: readonly LocalModelSnapshot[];
}
/** 中文：受限IPC协议；状态变更广播跨页面复用。 */
export const LOCAL_MODELS_IPC = {
  state: 'local-models:state',
  action: 'local-models:action',
  dismiss: 'local-models:dismiss',
  changed: 'local-models:changed',
} as const;
