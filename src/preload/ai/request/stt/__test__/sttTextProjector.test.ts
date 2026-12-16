import { describe, expect, it } from 'vitest';

import { createSttTextProjector } from '../sttTextProjector';

describe('createSttTextProjector', () => {
  it('将累计 partial 投影为只追加一次的公共文本', () => {
    const projector = createSttTextProjector({
      /** 中文：Provider partial 会重复携带当前分段的完整文本。 */
      partialTextIsCumulative: true,
      /** 中文：本测试不依赖 final 的累计语义。 */
      finalTextIsCumulative: false,
    });

    expect(projector.project({ phase: 'partial', text: 'hello' })).toEqual({
      text: 'hello',
    });
    expect(
      projector.project({ phase: 'partial', text: 'hello world' })
    ).toEqual({ text: ' world' });
  });

  it('累计文本发生改写时交付替换语义而不是吞掉有效内容', () => {
    const projector = createSttTextProjector({
      /** 中文：Provider 可能返回不再以前一快照为前缀的修订文本。 */
      partialTextIsCumulative: true,
      /** 中文：本测试只验证 partial 修订行为。 */
      finalTextIsCumulative: false,
    });

    projector.project({ phase: 'partial', text: '第一版文本' });

    expect(
      projector.project({ phase: 'partial', text: '修订后的文本' })
    ).toEqual({ text: '修订后的文本', textMode: 'replace' });
  });

  it('已明确为替换语义的事件不再按 Provider 累计规则二次处理', () => {
    const projector = createSttTextProjector({
      /** 中文：上游已经完成 Provider 专属文本投影。 */
      partialTextIsCumulative: false,
      /** 中文：上游 final 也已经是公共可交付文本。 */
      finalTextIsCumulative: false,
    });

    expect(
      projector.project({
        phase: 'partial',
        text: '当前修订文本',
        textMode: 'replace',
      })
    ).toEqual({ text: '当前修订文本', textMode: 'replace' });
  });

  it('当前 partial 已经展示时，累计 final 保留本次分段的完整文本', () => {
    const projector = createSttTextProjector({
      /** 中文：partial 与 final 都是当前识别分段的累计快照。 */
      partialTextIsCumulative: true,
      finalTextIsCumulative: true,
    });

    projector.project({ phase: 'partial', text: 'hello world' });

    expect(
      projector.project({ phase: 'final', text: 'hello world!' })
    ).toEqual({ text: 'hello world!' });
  });

  it('没有当前 partial 时，累计 final 仍只交付相对上次 final 的新增文本', () => {
    const projector = createSttTextProjector({
      /** 中文：Provider final 可能跨多个识别分段累计返回完整文本。 */
      partialTextIsCumulative: true,
      finalTextIsCumulative: true,
    });

    expect(projector.project({ phase: 'final', text: '第一句' })).toEqual({
      text: '第一句',
    });
    expect(projector.project({ phase: 'final', text: '第一句第二句' })).toEqual(
      { text: '第二句' }
    );
  });

  it('切换识别分段时清除上一段累计基线，避免跨段吞字或追加历史文本', () => {
    const projector = createSttTextProjector({
      /** 中文：Mock/云端长连接 partial 返回当前分段累计快照。 */
      partialTextIsCumulative: true,
      /** 中文：Mock/云端长连接 final 返回当前分段累计快照。 */
      finalTextIsCumulative: true,
    });

    expect(
      projector.project({
        phase: 'partial',
        text: '第一段',
        /** 中文：第一句的稳定识别分段编号。 */
        segmentId: 1,
      })
    ).toEqual({ text: '第一段' });
    expect(
      projector.project({
        phase: 'final',
        text: '第一段',
        /** 中文：第一句最终结果仍属于原分段。 */
        segmentId: 1,
      })
    ).toEqual({ text: '第一段' });
    expect(
      projector.project({
        phase: 'partial',
        text: '第二段',
        /** 中文：第二句必须启用新的累计基线。 */
        segmentId: 2,
      })
    ).toEqual({ text: '第二段' });
  });
});
