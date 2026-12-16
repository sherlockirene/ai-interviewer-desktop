// 会话来源用于区分模拟面试与旧版实时面试。
/** 从会话元数据读取来源；缺少来源的历史会话按实时面试处理。 */
export const getInterviewSessionKind = (
  /** 会话保存的元数据。 */ metadata: Record<string, unknown> | undefined
): 'mock' | 'live' => (metadata?.kind === 'mock' ? 'mock' : 'live');
