import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { QaAnswerCardVisualPrototype } from '../__storybooks__/QaAnswerCardVisualPrototype';

describe('QA answer card visual prototype', () => {
  it('在部分结果失败时仍展示可用回答和保留提示', () => {
    const html = renderToString(
      <QaAnswerCardVisualPrototype state="partialFailure" />
    );

    expect(html).toContain('连接中断，已保留当前回答');
    expect(html).toContain('已完成风险梳理');
  });
});
