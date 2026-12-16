// 单卡不完整结果在原区块位置使用的提示组件。

/** 原位缺失提示的展示参数。 */
export interface SingleCardMissingSectionProps {
  /** 用于测试和定位的稳定区块标识。 */
  section: string;
  /** 缺失区块原本承担的信息名称。 */
  title: string;
  /** 说明缺失范围以及用户可采取的动作。 */
  message: string;
}

/** 保持 Ready 区块顺序并明确指出当前缺失内容。 */
export const SingleCardMissingSection = ({
  section,
  title,
  message,
}: SingleCardMissingSectionProps) => (
  <section
    className="rounded-md border border-dashed border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] p-3"
    data-missing-section={section}
  >
    <h4 className="text-xs font-medium text-[var(--ui-status-warning)]">
      {title}
    </h4>
    <p className="mt-1 text-xs leading-5 text-[var(--ui-text-secondary)]">
      {message}
    </p>
  </section>
);
