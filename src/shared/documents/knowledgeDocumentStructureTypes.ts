// 中文：格式无关的知识文档结构内容及原文位置契约。
import type { DocumentExtractionMethod } from './types';

/** 中文：分块可以保留的内容关系；它不声称理解任意正文语义。 */
export type KnowledgeDocumentContentKind =
  | 'prose'
  | 'question_answer'
  | 'code'
  | 'table';

/** 中文：一段连续原文及其可靠的章节/代码结构线索。 */
export interface KnowledgeDocumentUnit {
  /** 中文：可进入 Embedding 正文的原文片段。 */
  text: string;
  /** 中文：当前页原文中的起始 UTF-16 偏移。 */
  sourceStart: number;
  /** 中文：当前页原文中的结束 UTF-16 偏移，不包含此处字符。 */
  sourceEnd: number;
  /** 中文：内容类别；未识别结构时保持普通正文。 */
  contentKind: KnowledgeDocumentContentKind;
  /** 中文：从文档标题到当前内容所属章节的标题路径。 */
  sectionPath: string[];
  /** 中文：来源解析块确认的提取方法；未知时不设置。 */
  sourceMethod?: DocumentExtractionMethod;
  /** 中文：代码围栏起始标记，仅代码块具有此字段。 */
  codeOpeningFence?: string;
  /** 中文：代码围栏闭合标记，仅代码块具有此字段。 */
  codeClosingFence?: string;
  /** 中文：代码语言提示，仅源 Markdown 明确提供时存在。 */
  codeLanguage?: string;
  /** 中文：问答超长拆分时每块重复的原文问题。 */
  questionText?: string;
  /** 中文：答案原文在来源页中的起始偏移。 */
  answerSourceStart?: number;
  /** 中文：超长表格拆分时可重复的标题行和分隔行。 */
  tableHeader?: string;
  /** 中文：表格首条数据行在来源页中的起始偏移。 */
  tableRowsStart?: number;
  /** 中文：超长代码去掉围栏后的原文起始位置。 */
  codeBodyStart?: number;
  /** 中文：超长代码去掉围栏后的原文结束位置。 */
  codeBodyEnd?: number;
}
