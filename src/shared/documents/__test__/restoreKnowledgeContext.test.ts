import { describe, expect, it } from 'vitest';
import { restoreKnowledgeContext } from '../restoreKnowledgeContext';

describe('恢复可核实的知识上下文', () => {
  it('只恢复同一来源段落中指代词所需的前一句', () => {
    const text = '第一条。\n- 指针转换与改写 vptr 是不同操作。后者不属于本例。\n\n下一段';
    const start = text.indexOf('后者');
    const result = restoreKnowledgeContext({ pageText: text, sourceStart: start, sourceEnd: start + '后者不属于本例。'.length, content: '章节：专题\n后者不属于本例。', contentKind: 'prose' });
    expect(result).toBe('章节：专题\n- 指针转换与改写 vptr 是不同操作。后者不属于本例。');
  });
  it('补齐紧随引导句的完整表头和表格行', () => {
    const text = '状态有两种：\n\n| 类型 | 含义 |\n| --- | --- |\n| A | 变化 |\n\n之后';
    expect(restoreKnowledgeContext({pageText:text,sourceStart:0,sourceEnd:'状态有两种：'.length,content:'状态有两种：',contentKind:'prose'})).toBe('状态有两种：\n\n| 类型 | 含义 |\n| --- | --- |\n| A | 变化 |');
  });
  it('不猜测不连续的来源、普通短句和不完整表格', () => {
    expect(restoreKnowledgeContext({pageText:'真实正文',sourceStart:0,sourceEnd:4,content:'后者有问题',contentKind:'prose'})).toBeNull();
    expect(restoreKnowledgeContext({pageText:'RAII 管理资源。',sourceStart:0,sourceEnd:10,content:'RAII 管理资源。',contentKind:'prose'})).toBeNull();
    expect(restoreKnowledgeContext({pageText:'情况：\n\n| 不完整 |',sourceStart:0,sourceEnd:3,content:'情况：',contentKind:'prose'})).toBeNull();
  });
});
