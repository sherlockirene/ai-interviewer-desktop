// 中文：安全打开通知关联的会话。
/** 中文：打开会话所需的读取与失败反馈端口。 */
export interface NotificationSessionPorts {
  /** 中文：读取并选择指定会话。 */
  selectSession(sessionId: string): Promise<void>;
  /** 中文：选择完成后的实际会话状态。 */
  getViewState(): {
    /** 中文：当前加载完成的会话。 */
    selectedSession?: { id: string } | null;
    /** 中文：当前正在选择或已经选择的会话标识。 */
    selectedSessionId?: string | null;
  };
  /** 中文：会话不存在或加载失败时提示用户。 */
  onUnavailable(): void;
}

/** 中文：仅在目标会话真实加载成功后报告可导航。 */
export async function openNotificationSession(
  /** 中文：原通知关联的会话标识。 */ sessionId: string,
  /** 中文：既有会话服务与用户反馈端口。 */ ports: NotificationSessionPorts
): Promise<boolean> {
  const previousId = ports.getViewState().selectedSession?.id;
  try {
    await ports.selectSession(sessionId);
    const selected = ports.getViewState();
    if (
      selected.selectedSession?.id === sessionId &&
      (selected.selectedSessionId === undefined ||
        selected.selectedSessionId === sessionId)
    )
      return true;
  } catch {
    /* 失败统一交由调用方提示。 */
  }
  // 中文：目标不存在时恢复原会话；用户已切到其他会话则不覆盖其选择。
  const current = ports.getViewState();
  if (
    previousId &&
    (!current.selectedSession || current.selectedSessionId === sessionId)
  ) {
    try {
      await ports.selectSession(previousId);
    } catch {
      /* 保留失败提示。 */
    }
  }
  ports.onUnavailable();
  return false;
}
